import { expect, type Page } from '@playwright/test';
import { member, pack, revenue } from '../builders';
import { given, step } from '../case';
import { netAmount, rowOf, showCoach, tickOf } from '../screen';
import { mine, openPermissions, openPhones, switchPermission, test } from './gym';

/** Em Thử còn hạn đến 01/01, đã đóng 1.200.000; Anh Vé có vé 12 buổi. */
const book = {
  members: [member(), member({ id: 'm2', name: 'Anh Vé' })],
  packages: [
    pack(),
    pack({ id: 'p2', memberId: 'm2', totalSessions: 12, endOn: '2027-01-10', amount: 900_000 }),
  ],
};

const settingsMenu = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('link');

test(
  'PQ-01 Quyền bật sẵn của HLV mới',
  given('Tài khoản Thầy Thử vừa tạo, chưa chỉnh quyền. Em Thử đã đóng 1.200.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, book);
    await step('HLV mở Học viên → có Cộng ngày hàng loạt, không có nút Thêm', async () => {
      await trainer.getByRole('link', { name: 'Học viên' }).click();
      await expect(trainer.getByRole('link', { name: 'Cộng ngày hàng loạt' })).toBeVisible();
      await expect(trainer.getByRole('link', { name: 'Thêm' })).toHaveCount(0);
    });
    await step('HLV mở hồ sơ Anh Vé → tích được, không gia hạn, không sửa hồ sơ', async () => {
      await rowOf(trainer, 'Anh Vé').getByRole('link').first().click();
      await expect(trainer.getByRole('button', { name: 'Tích hôm nay' })).toBeEnabled();
      await expect(trainer.getByRole('link', { name: 'Gia hạn' })).toHaveCount(0);
      await expect(trainer.getByRole('link', { name: 'Sửa hồ sơ' })).toHaveCount(0);
    });
    await step('HLV mở Cài đặt → chỉ có mục Tài khoản', async () => {
      await trainer.goto('/#/settings');
      await expect(settingsMenu(trainer)).toHaveText([/^Tài khoản/]);
    });
    await step('Quản trị mở Cài đặt → đủ 5 mục', async () => {
      await admin.goto('/#/settings');
      await expect(settingsMenu(admin)).toHaveText([
        /^Tài khoản/,
        /^HLV và phân quyền/,
        /^Ca tập và quy định/,
        /^Google Sheets/,
        /^Dữ liệu và sao lưu/,
      ]);
    });
  },
);

test(
  'PQ-02 Bật, tắt từng quyền có hiệu lực ngay trên máy HLV',
  given('Quản trị và Thầy Thử cùng đang mở ứng dụng'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, book);
    await openPermissions(admin);
    await step('Tắt Điểm danh, tích vé → ô tích trên máy HLV bị khoá', async () => {
      await expect(tickOf(trainer, 'Anh Vé')).toBeEnabled();
      await switchPermission(admin, /Điểm danh, tích vé/);
      await expect(tickOf(trainer, 'Anh Vé')).toBeDisabled();
    });
    await step('Tắt Cộng ngày hàng loạt → nút đó trên máy HLV biến mất', async () => {
      await trainer.goto('/#/members');
      await expect(trainer.getByRole('link', { name: 'Cộng ngày hàng loạt' })).toBeVisible();
      await switchPermission(admin, /Cộng ngày hàng loạt/);
      await expect(trainer.getByRole('link', { name: 'Cộng ngày hàng loạt' })).toHaveCount(0);
    });
    await step('Bật Thêm, sửa học viên → máy HLV có nút Thêm', async () => {
      await switchPermission(admin, /Thêm, sửa học viên/);
      await expect(trainer.getByRole('link', { name: 'Thêm' })).toBeVisible();
    });
    await step('Bật Ghi đóng tiền, gia hạn → hồ sơ trên máy HLV có nút Gia hạn', async () => {
      await trainer.goto('/#/members/m1');
      await expect(trainer.getByRole('link', { name: 'Gia hạn' })).toHaveCount(0);
      await switchPermission(admin, /Ghi đóng tiền, gia hạn/);
      await expect(trainer.getByRole('link', { name: 'Gia hạn' })).toBeVisible();
    });
    await step('Tắt Soạn giáo án, bài tập → máy HLV chỉ còn xem giáo án', async () => {
      await trainer.goto('/#/training/new');
      await expect(trainer.getByRole('button', { name: 'Lưu giáo án' })).toBeVisible();
      await switchPermission(admin, /Soạn giáo án, bài tập/);
      await expect(trainer.getByRole('button', { name: 'Lưu giáo án' })).toHaveCount(0);
    });
  },
);

const ADMIN_SCREENS = [
  'members/new',
  'members/m1/edit',
  'members/m1/packages/new',
  'members/m1/packages/p1',
  'settings/class',
  'settings/coaches',
  'settings/coaches/hlv-2',
  'settings/sheets',
  'settings/data',
  'settings/import',
];

test(
  'PQ-03 HLV gõ thẳng địa chỉ trang quản trị thì không vào được',
  given('Tài khoản Thầy Thử với quyền bật sẵn'),
  async ({ browser }) => {
    const { trainer } = await openPhones(browser, book);
    await step(
      `HLV mở thẳng ${ADMIN_SCREENS.length} trang của quản trị → đều bị đưa về Hôm nay`,
      async () => {
        for (const screen of ADMIN_SCREENS) {
          await trainer.goto(`/#/${screen}`);
          await expect(trainer, screen).toHaveURL(/#\/$/);
          await expect(trainer.getByRole('heading', { name: 'Hôm nay' })).toBeVisible();
        }
      },
    );
  },
);

test(
  'PQ-04 HLV không thấy số tiền khách đóng',
  given('Em Thử đã đóng 1.200.000 cho gói đến 01/01/2027'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, book);
    await step('Quản trị mở hồ sơ Em Thử → thấy 1.200.000', async () => {
      await admin.goto('/#/members/m1');
      await expect(admin.getByText('1.200.000 đ')).toBeVisible();
    });
    await step('HLV mở cùng hồ sơ → thấy ngày đóng và hạn, không thấy số tiền', async () => {
      await trainer.goto('/#/members/m1');
      await expect(rowOf(trainer, '01/12/2026')).toContainText('đến 01/01/2027');
      await expect(trainer.getByText('1.200.000')).toHaveCount(0);
    });
  },
);

test(
  'PQ-05 HLV được ghi đóng tiền thì hoa hồng về đúng sổ mình, đúng tỉ lệ',
  given('Thầy Thử có quyền Ghi đóng tiền, tỉ lệ quản trị đặt là 30%'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, book, { packages: true });
    await step('HLV gia hạn cho Em Thử → không có ô chọn HLV, không sửa được tỉ lệ', async () => {
      await trainer.goto('/#/members/m1');
      await trainer.getByRole('link', { name: 'Gia hạn' }).click();
      await expect(trainer.getByText(/Hoa hồng của bạn: 30% = 360\.000 đ/)).toBeVisible();
      await expect(trainer.getByLabel('Hoa hồng của')).toHaveCount(0);
      await expect(trainer.getByLabel('Tỉ lệ hoa hồng')).toHaveCount(0);
    });
    await step('Bấm Ghi đóng tiền → sổ của HLV có 360.000', async () => {
      await trainer.getByRole('button', { name: 'Ghi đóng tiền' }).click();
      await expect(trainer.getByText('Đã ghi đóng tiền cho Em Thử.')).toBeVisible();
      await trainer.goto('/#/income');
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
    });
    await step('Quản trị mở Hoa hồng → khoản đó nằm ở sổ Thầy Thử', async () => {
      await admin.getByRole('link', { name: 'Hoa hồng' }).click();
      await showCoach(admin, 'Thầy Thử');
      await expect(netAmount(admin)).toHaveText('360.000 đ');
      await expect(rowOf(admin, 'Em Thử')).toContainText('30% = 360.000 đ');
    });
  },
);

test(
  'PQ-06 Bật Toàn quyền thì HLV làm được như quản trị, tắt thì trở lại như cũ',
  given('Tháng này HLV chính có 600.000 hoa hồng, Thầy Thử có 360.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, {
      ...book,
      revenues: [revenue({ amount: 2_000_000 }), revenue({ ...mine, id: 'r2' })],
    });
    await openPermissions(admin);
    await trainer.getByRole('link', { name: 'Hoa hồng' }).click();
    await expect(netAmount(trainer)).toHaveText('360.000 đ');
    await step('Quản trị bật Toàn quyền → máy HLV thấy hoa hồng của cả hai người', async () => {
      await switchPermission(admin, /Toàn quyền như quản trị/);
      await expect(trainer.getByText('Trả cho các HLV')).toBeVisible();
      await expect(netAmount(trainer)).toHaveText('960.000 đ');
    });
    await step('Quản trị tắt Toàn quyền → máy HLV chỉ còn 360.000 của mình', async () => {
      await switchPermission(admin, /Toàn quyền như quản trị/);
      await expect(trainer.getByText('Trả cho các HLV')).toHaveCount(0);
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
    });
  },
);

test(
  'PQ-07 Cho nghỉ dạy thì khoá ngay, cho dạy lại thì mở',
  given('Thầy Thử đang mở ứng dụng, sổ có 360.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, { ...book, revenues: [revenue(mine)] });
    await openPermissions(admin);
    await step(
      'Quản trị bấm Cho nghỉ dạy và khoá tài khoản → máy HLV bị đưa ra ngoài',
      async () => {
        await admin.getByRole('button', { name: 'Cho nghỉ dạy và khoá tài khoản' }).click();
        await admin.getByRole('button', { name: 'Nghỉ dạy', exact: true }).click();
        await expect(
          trainer.getByRole('heading', { name: 'Tài khoản chưa được cấp quyền' }),
        ).toBeVisible();
      },
    );
    await step('Quản trị xem danh sách HLV → Thầy Thử ở mục Đã nghỉ dạy, đang khoá', async () => {
      await admin.goto('/#/settings/coaches');
      await expect(admin.getByRole('heading', { name: 'Đã nghỉ dạy' })).toBeVisible();
      await expect(rowOf(admin, 'Thầy Thử')).toContainText('đang khoá');
    });
    await step('Quản trị bấm Cho dạy lại → HLV vào lại được, sổ còn nguyên 360.000', async () => {
      await admin.getByRole('link', { name: /Thầy Thử/ }).click();
      await admin.getByRole('button', { name: 'Cho dạy lại' }).click();
      await admin.getByRole('button', { name: 'Dạy lại', exact: true }).click();
      await trainer.getByRole('link', { name: 'Hoa hồng' }).click();
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
    });
  },
);

test(
  'PQ-08 Mất quyền lúc đang mất mạng thì máy chủ không nhận, sổ chung không sai',
  given('Anh Vé còn 12 buổi. Máy của Thầy Thử đang mất mạng'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, book);
    await expect(tickOf(trainer, 'Anh Vé')).toContainText('Còn 12 buổi');
    await step('HLV tích Anh Vé → máy HLV ghi còn 11 buổi', async () => {
      await trainer.context().setOffline(true);
      await tickOf(trainer, 'Anh Vé').click();
      await expect(tickOf(trainer, 'Anh Vé')).toContainText('Còn 11 buổi');
    });
    await step('Quản trị tắt quyền điểm danh, rồi HLV có mạng lại → báo bị từ chối', async () => {
      await openPermissions(admin);
      await switchPermission(admin, /Điểm danh, tích vé/);
      await trainer.context().setOffline(false);
      await trainer.goto('/#/settings/account');
      await expect(trainer.getByText('1 thay đổi bị từ chối')).toBeVisible({ timeout: 20_000 });
      await admin.goto('/#/');
      await expect(tickOf(admin, 'Anh Vé')).toContainText('Còn 12 buổi');
    });
    await step('HLV bấm Bỏ các thay đổi này → máy HLV trở về 12 buổi', async () => {
      await trainer.getByRole('button', { name: 'Bỏ các thay đổi này' }).click();
      await trainer
        .getByRole('dialog')
        .getByRole('button', { name: 'Bỏ các thay đổi này' })
        .click();
      await expect(trainer.getByText(/Đã đồng bộ lúc/)).toBeVisible();
      await trainer.goto('/#/');
      await expect(tickOf(trainer, 'Anh Vé')).toContainText('Còn 12 buổi');
    });
  },
);
