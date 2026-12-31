import { expect, test, type Browser, type Page } from '@playwright/test';
import { createLogin, resetServer, seed } from './emulator';

const PASSWORD = 'mat-khau-gia';
const OWNER = 'chu@example.com';
const COACH = 'hlv@example.com';

test.beforeEach(resetServer);

/** Mở ứng dụng trên một máy mới tinh. */
async function openDevice(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  return page;
}

async function fillLogin(page: Page, email: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD);
}

async function signIn(page: Page, email: string) {
  await fillLogin(page, email);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
}

async function signUpAsOwner(page: Page, email: string) {
  await fillLogin(page, email);
  await page.getByText('Chưa có tài khoản?').click();
  await page.getByRole('button', { name: 'Tạo tài khoản chủ phòng tập' }).click();
}

const amount = (page: Page) => page.locator('.net-amount');
const paidSwitch = (page: Page) => page.getByRole('switch', { name: /Đã nhận tiền hoa hồng/ });

test('quản trị và HLV dùng hai máy: tạo tài khoản, tích vé, duyệt chi, khoá tháng', async ({
  browser,
}) => {
  const admin = await openDevice(browser);
  await signUpAsOwner(admin, OWNER);
  await expect(admin.getByRole('heading', { name: 'Sổ còn trống' })).toBeVisible();

  await test.step('quản trị tạo HLV và tài khoản cho HLV', async () => {
    await admin.getByRole('link', { name: 'Cài đặt' }).click();
    await admin.getByRole('link', { name: /HLV và phân quyền/ }).click();
    await admin.getByRole('link', { name: 'Thêm HLV' }).click();
    await admin.getByLabel('Tên HLV').fill('Thầy Thử');
    await admin.getByRole('button', { name: 'Tiếp tục' }).click();
    await admin.getByLabel('Email của HLV').fill(COACH);
    await admin.getByLabel('Mật khẩu').fill(PASSWORD);
    await admin.getByRole('button', { name: 'Tạo tài khoản' }).click();
    await expect(admin.getByRole('button', { name: 'Lưu phân quyền' })).toBeVisible();
  });

  const phone = await openDevice(browser);
  await test.step('HLV đăng nhập, chỉ thấy phần của mình', async () => {
    await signIn(phone, COACH);
    await expect(phone.getByRole('heading', { name: 'Chưa có học viên' })).toBeVisible();
    await phone.getByRole('link', { name: 'Cài đặt' }).click();
    await expect(phone.getByRole('link', { name: /Tài khoản/ })).toBeVisible();
    await expect(phone.getByRole('link', { name: /HLV và phân quyền/ })).toBeHidden();
    await phone.goto('/#/settings/coaches');
    await expect(phone.getByRole('heading', { name: 'Hôm nay' })).toBeVisible();
  });

  await test.step('quản trị bán vé tích, HLV tích ngày đi tập', async () => {
    await admin.goto('/#/members/new');
    await admin.getByLabel('Tên', { exact: true }).fill('Anh Mẫu');
    await admin.getByRole('button', { name: 'Lưu và ghi đóng tiền' }).click();
    await admin.getByRole('button', { name: 'Vé tích' }).click();
    await admin.getByLabel('Giá gói').fill('1200000');
    await admin.getByLabel('Hoa hồng của').selectOption('Thầy Thử');
    await admin.getByRole('button', { name: 'Ghi đóng tiền' }).click();
    await expect(admin.getByText('Đã ghi đóng tiền cho Anh Mẫu.')).toBeVisible();
    await admin.goto('/#/');

    const tick = phone.getByRole('checkbox', { name: /Anh Mẫu/ });
    await expect(tick).toContainText('Còn 12 buổi');
    await tick.click();
    await expect(tick).toContainText('Còn 11 buổi');
    await expect(admin.getByRole('checkbox', { name: /Anh Mẫu/ })).toBeChecked();
  });

  await test.step('khoản chi của HLV chỉ được tính khi quản trị duyệt', async () => {
    await phone.getByRole('link', { name: 'Hoa hồng' }).click();
    await expect(amount(phone)).toHaveText('360.000 đ');
    await phone.getByRole('link', { name: 'Thêm khoản chi' }).click();
    await phone.getByLabel('Nội dung').fill('Mua băng tay');
    await phone.getByLabel('Số tiền').fill('200000');
    await phone.getByRole('button', { name: 'Gửi duyệt' }).click();
    await expect(phone.getByText('Chờ duyệt', { exact: true })).toBeVisible();
    await expect(amount(phone)).toHaveText('360.000 đ');

    await expect(admin.getByRole('heading', { name: 'Chờ bạn duyệt' })).toBeVisible();
    await admin.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await expect(amount(phone)).toHaveText('560.000 đ');
  });

  await test.step('khoản trừ chỉ được tính khi HLV duyệt', async () => {
    await admin.getByRole('link', { name: 'Hoa hồng' }).click();
    await admin.getByRole('button', { name: 'Thầy Thử', exact: true }).click();
    await admin.getByRole('link', { name: 'Thêm khoản chi, khoản trừ' }).click();
    await admin.getByLabel('Nội dung').fill('Đi Sapa');
    await admin.getByLabel('Số tiền').fill('100000');
    await admin.getByRole('button', { name: 'Gửi duyệt' }).click();
    await expect(amount(admin)).toHaveText('560.000 đ');

    await phone.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await expect(amount(phone)).toHaveText('460.000 đ');
    await expect(amount(admin)).toHaveText('460.000 đ');
  });

  await test.step('HLV xác nhận đã nhận tiền thì tháng bị khoá, chỉ quản trị mở lại', async () => {
    await expect(paidSwitch(admin)).toBeDisabled();
    await paidSwitch(phone).click();
    await expect(phone.getByRole('dialog')).toContainText('Chắc chắn đã nhận đủ tiền?');
    await phone.getByRole('button', { name: 'Đã nhận đủ tiền' }).click();
    await expect(paidSwitch(phone)).toBeChecked();
    await expect(paidSwitch(phone)).toBeDisabled();

    await expect(paidSwitch(admin)).toBeChecked();
    await expect(admin.getByRole('link', { name: 'Thêm khoản thu' })).toBeHidden();
    await paidSwitch(admin).click();
    await admin.getByRole('button', { name: 'Mở lại tháng này' }).click();
    await expect(paidSwitch(phone)).not.toBeChecked();
    await expect(paidSwitch(phone)).toBeEnabled();
  });

  await test.step('đổi quyền và khoá tài khoản có hiệu lực ngay trên máy HLV', async () => {
    await phone.goto('/#/');
    const tick = phone.getByRole('checkbox', { name: /Anh Mẫu/ });
    await expect(tick).toBeEnabled();
    await admin.goto('/#/settings/coaches');
    await admin.getByRole('link', { name: /Thầy Thử/ }).click();
    await admin.getByRole('switch', { name: /Điểm danh, tích vé/ }).click();
    await admin.getByRole('button', { name: 'Lưu phân quyền' }).click();
    await expect(tick).toBeDisabled();

    await admin.getByRole('button', { name: 'Cho nghỉ dạy và khoá tài khoản' }).click();
    await admin.getByRole('button', { name: 'Nghỉ dạy', exact: true }).click();
    await expect(
      phone.getByRole('heading', { name: 'Tài khoản chưa được cấp quyền' }),
    ).toBeVisible();
    await phone.getByRole('button', { name: 'Đăng xuất' }).click();
    await expect(phone.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  });
});

test('phòng tập đã có chủ thì người lạ tự đăng ký cũng không thấy gì', async ({ browser }) => {
  await signUpAsOwner(await openDevice(browser), OWNER);
  const stranger = await openDevice(browser);
  await signUpAsOwner(stranger, 'la@example.com');
  await expect(
    stranger.getByRole('heading', { name: 'Tài khoản chưa được cấp quyền' }),
  ).toBeVisible();
});

test('đăng nhập lần đầu bằng bản 2 thì sổ của bản 1.x trên máy chủ còn nguyên', async ({
  browser,
}) => {
  const uid = await createLogin(OWNER, PASSWORD);
  const meta = { updatedAt: 1, deleted: 0 };
  const old = [
    [
      'members',
      {
        ...{ id: 'm1', name: 'Học Viên Cũ', phone: '', birthday: null, schedule: {} },
        ...{ scheduleNote: '', goal: '', note: '', starred: false, archived: false },
      },
    ],
    [
      'revenues',
      {
        ...{ id: 'r1', month: '2026-09', payer: 'Học Viên Cũ', memberId: 'm1', packageId: null },
        ...{ amount: 1_000_000, rate: 0.3, note: '', order: 0 },
      },
    ],
    [
      'payrolls',
      {
        ...{ id: '2026-09', workedDays: 15, totalDays: 30, paid: true },
        adjustments: [{ label: 'Đi chơi', amount: -50_000 }],
      },
    ],
  ] as const;
  for (const [table, data] of old)
    await seed(`users/${uid}/records/${table}__${data.id}`, {
      ...{ table, id: data.id, updatedAt: meta.updatedAt, data: { ...data, ...meta } },
      syncedAt: 'không dùng tới',
    });

  const first = await openDevice(browser);
  await signIn(first, OWNER);
  // Máy thứ hai chỉ đọc nhánh mới, nên thấy được nghĩa là dữ liệu cũ đã được chuyển sang.
  const second = await openDevice(browser);
  await signIn(second, OWNER);
  for (const page of [first, second]) {
    await page.goto('/#/members');
    await expect(page.getByText('Học Viên Cũ')).toBeVisible();
    await page.goto('/#/income');
    await expect(page.getByRole('button', { name: /Tháng 9\/2026/ })).toContainText('100.000 đ');
    await expect(page.getByRole('button', { name: /Tháng 9\/2026/ })).toContainText('Đã nhận');
  }
});
