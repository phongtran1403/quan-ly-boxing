import { expect, type Page } from '@playwright/test';
import { attended, member, pack } from '../builders';
import { given, step } from '../case';
import { rowOf, sellTicket } from '../screen';
import { openBook, test } from './book';

const remaining = (page: Page) => page.locator('.ticket .package-remaining');
const stamps = (page: Page) => page.locator('.stamps .stamped');
const day = (page: Page, date: string) => page.getByRole('button', { name: date, exact: true });

/** Vé 12 buổi bán ngày 01/12, dùng đến 10/01/2027. */
const ticket = (patch: Parameters<typeof pack>[0] = {}) =>
  pack({ totalSessions: 12, endOn: '2027-01-10', ...patch });

async function openTicket(page: Page, patch: Parameters<typeof pack>[0] = {}) {
  await openBook(page, { members: [member({ name: 'Anh Vé' })], packages: [ticket(patch)] });
  await page.goto('/#/members/m1');
}

test('VT-01 Bán vé tích 12 buổi cho khách mới', given('Sổ trống'), async ({ page }) => {
  await step('Thêm học viên, chọn Vé tích, nhập giá rồi ghi đóng tiền → báo đã ghi', () =>
    sellTicket(page, 'Anh Mẫu'),
  );
  await step('Mở hồ sơ → vé 12 ô còn trống, còn 12 buổi, có ngày hết hạn', async () => {
    await page.getByRole('link', { name: 'Mở hồ sơ Anh Mẫu' }).click();
    await expect(remaining(page)).toHaveText('Còn 12 buổi · Còn 31 ngày');
    await expect(page.locator('.stamps li')).toHaveCount(12);
    await expect(stamps(page)).toHaveCount(0);
    await expect(page.getByText('vé dùng đến 30/01/2027')).toBeVisible();
  });
});

test(
  'VT-02 Khách đến tập thì tích hôm nay, bấm lại thì bỏ tích',
  given('Anh Vé có vé 12 buổi, chưa tập buổi nào'),
  async ({ page }) => {
    await openTicket(page);
    await step('Bấm Tích hôm nay → còn 11 buổi, trên vé có dấu 30/12', async () => {
      await page.getByRole('button', { name: 'Tích hôm nay', exact: true }).click();
      await expect(remaining(page)).toContainText('Còn 11 buổi');
      await expect(stamps(page)).toHaveText(['30/12']);
    });
    await step('Bấm Bỏ tích hôm nay → còn 12 buổi, vé trống lại', async () => {
      await page.getByRole('button', { name: 'Bỏ tích hôm nay' }).click();
      await expect(remaining(page)).toContainText('Còn 12 buổi');
      await expect(stamps(page)).toHaveCount(0);
    });
  },
);

test(
  'VT-03 Quên tích hôm trước thì tích bù trên lịch',
  given('Anh Vé có vé 12 buổi, chưa tập buổi nào'),
  async ({ page }) => {
    await openTicket(page);
    await step('Bấm ngày 28/12 trên lịch → còn 11 buổi, trên vé có dấu 28/12', async () => {
      await day(page, '28/12/2026').click();
      await expect(remaining(page)).toContainText('Còn 11 buổi');
      await expect(stamps(page)).toHaveText(['28/12']);
    });
    await step('Bấm lại ngày 28/12 → bỏ tích, còn 12 buổi', async () => {
      await day(page, '28/12/2026').click();
      await expect(remaining(page)).toContainText('Còn 12 buổi');
    });
    await step('Ngày 31/12 chưa tới → không bấm được', () =>
      expect(day(page, '31/12/2026')).toBeDisabled(),
    );
  },
);

test(
  'VT-04 Tích ở màn hình Hôm nay, kể cả của ngày trước',
  given('Anh Vé có vé 12 buổi, không có lịch tập cố định'),
  async ({ page }) => {
    await openTicket(page);
    const row = page.getByRole('checkbox', { name: /Anh Vé/ });
    await step('Mở Hôm nay → có tên Anh Vé trong nhóm Vé tích', async () => {
      await page.goto('/#/');
      await expect(page.getByRole('heading', { name: 'Vé tích' })).toBeVisible();
      await expect(row).not.toBeChecked();
    });
    await step('Bấm vào tên → được tích, còn 11 buổi', async () => {
      await row.click();
      await expect(row).toBeChecked();
      await expect(row).toContainText('Còn 11 buổi');
    });
    await step('Bấm mũi tên về hôm qua, bấm vào tên → tích thêm 29/12, còn 10 buổi', async () => {
      await page.getByRole('button', { name: 'Ngày trước' }).click();
      await expect(row).not.toBeChecked();
      await row.click();
      await expect(row).toBeChecked();
      await expect(row).toContainText('Còn 10 buổi');
    });
  },
);

test(
  'VT-05 Vé sắp hết, hết vé thì nhắc thu tiền',
  given('Anh Vé có vé 3 buổi, chưa tập buổi nào'),
  async ({ page }) => {
    await openTicket(page, { totalSessions: 3 });
    const renewals = page.locator('section').filter({ hasText: 'Cần đóng tiền' });
    await step('Tích 1 buổi → còn 2 buổi, tên hiện ở mục Cần đóng tiền', async () => {
      await day(page, '28/12/2026').click();
      await expect(remaining(page)).toContainText('Còn 2 buổi');
      await page.goto('/#/');
      await expect(renewals).toContainText('Anh Vé');
    });
    await step('Tích đủ 3 buổi → báo hết số buổi', async () => {
      await page.goto('/#/members/m1');
      for (const date of ['29/12/2026', '30/12/2026']) await day(page, date).click();
      await expect(remaining(page)).toContainText('Hết số buổi');
      await page.goto('/#/');
      await expect(renewals).toContainText('Hết số buổi');
    });
    await step('Tập thêm khi vé đã hết → buổi thừa đóng dấu đỏ ngoài vé', async () => {
      await page.goto('/#/members/m1');
      await day(page, '27/12/2026').click();
      await expect(page.locator('.stamps .over')).toHaveText(['30/12']);
    });
  },
);

test(
  'VT-06 Mua vé mới khi vé cũ còn buổi thì cộng dồn được',
  given('Anh Vé còn 2 buổi trên vé cũ 12 buổi'),
  async ({ page }) => {
    await openTicket(page, { usedBefore: 10 });
    await step('Bấm Gia hạn → báo vé cũ còn 2 buổi chưa tập', async () => {
      await page.getByRole('link', { name: 'Gia hạn' }).click();
      await expect(page.getByText('Vé cũ còn 2 buổi chưa tập.')).toBeVisible();
    });
    await step('Bấm Cộng dồn sang vé mới rồi ghi đóng tiền → vé mới có 14 buổi', async () => {
      await page.getByRole('button', { name: 'Cộng dồn sang vé mới' }).click();
      await expect(page.getByLabel('Số buổi trên vé')).toHaveValue('14');
      await page.getByRole('button', { name: 'Ghi đóng tiền' }).click();
      await expect(remaining(page)).toContainText('Còn 14 buổi');
    });
  },
);

test(
  'VT-07 Tập buổi cuối rồi mua vé mới ngay hôm đó thì không bị trừ hai lần',
  given('Anh Vé còn đúng 1 buổi trên vé cũ'),
  async ({ page }) => {
    await openTicket(page, { usedBefore: 11 });
    await step('Bấm Tích hôm nay → vé cũ hết số buổi', async () => {
      await page.getByRole('button', { name: 'Tích hôm nay', exact: true }).click();
      await expect(remaining(page)).toContainText('Hết số buổi');
    });
    await step('Bấm Gia hạn, ghi đóng tiền vé 12 buổi → vé mới còn đủ 12 buổi', async () => {
      await page.getByRole('link', { name: 'Gia hạn' }).click();
      await page.getByRole('button', { name: 'Ghi đóng tiền' }).click();
      await expect(remaining(page)).toContainText('Còn 12 buổi');
      await expect(page.getByText('Buổi hôm nay đã tính vào gói trước')).toBeVisible();
      await expect(day(page, '30/12/2026')).toHaveAttribute('aria-pressed', 'true');
    });
  },
);

test(
  'VT-08 Hết vé, mua vé mới rồi mới tập thì buổi hôm nay tính vào vé mới',
  given('Anh Vé đã dùng hết vé cũ 12 buổi'),
  async ({ page }) => {
    await openTicket(page, { usedBefore: 12 });
    await step('Bấm Gia hạn, ghi đóng tiền → vé mới còn 12 buổi', async () => {
      await page.getByRole('link', { name: 'Gia hạn' }).click();
      await page.getByRole('button', { name: 'Ghi đóng tiền' }).click();
      await expect(remaining(page)).toContainText('Còn 12 buổi');
    });
    await step('Bấm Tích hôm nay → vé mới còn 11 buổi', async () => {
      await page.getByRole('button', { name: 'Tích hôm nay', exact: true }).click();
      await expect(remaining(page)).toContainText('Còn 11 buổi');
    });
  },
);

test(
  'VT-09 Vé quá ngày dùng thì báo quá hạn dù còn buổi',
  given('Anh Vé còn 5 buổi, vé dùng đến 27/12/2026'),
  async ({ page }) => {
    await openTicket(page, { usedBefore: 7, endOn: '2026-12-27' });
    await step('Mở hồ sơ → còn 5 buổi nhưng quá hạn 3 ngày', () =>
      expect(remaining(page)).toHaveText('Còn 5 buổi · Quá hạn 3 ngày'),
    );
    await step('Mở Học viên, bấm Cần đóng → có tên Anh Vé', async () => {
      await page.goto('/#/members');
      await page.getByRole('button', { name: 'Cần đóng 1' }).click();
      await expect(rowOf(page, 'Anh Vé')).toBeVisible();
    });
  },
);

test(
  'VT-10 Vé không có hạn, và vé đã dùng dở từ trước khi có ứng dụng',
  given('Anh Vé có vé 12 buổi, chưa tích buổi nào'),
  async ({ page }) => {
    await openTicket(page);
    await step(
      'Mở lần đóng tiền, bấm Không hạn, ghi đã tập 5 buổi rồi lưu → còn 7 buổi, không còn hạn',
      async () => {
        await page.getByRole('link', { name: /01\/12\/2026/ }).click();
        await page.getByRole('button', { name: 'Không hạn' }).click();
        await page.getByLabel('Đã tập trước khi tích bằng ứng dụng').fill('5');
        await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
        await expect(remaining(page)).toHaveText('Còn 7 buổi');
      },
    );
    await step('Bấm Tích hôm nay → còn 6 buổi, vé có 6 ô đã dùng', async () => {
      await page.getByRole('button', { name: 'Tích hôm nay', exact: true }).click();
      await expect(remaining(page)).toHaveText('Còn 6 buổi');
      await expect(stamps(page)).toHaveCount(6);
    });
  },
);

test(
  'VT-11 Khách theo tháng đến tập ngoài lịch',
  given('Em Tháng đóng theo tháng, hôm nay không có lịch; đã tập ngày 28/12'),
  async ({ page }) => {
    await openBook(page, {
      members: [member({ name: 'Em Tháng', schedule: { '2': '17:30' } })],
      packages: [pack()],
      attendance: [attended('2026-12-28')],
    });
    await step('Mở Hôm nay → không có tên Em Tháng', async () => {
      await page.goto('/#/');
      await expect(page.getByText('Không có ai xếp lịch hôm nay.')).toBeVisible();
    });
    await step('Bấm Thêm người tập ngoài lịch, chọn Em Tháng → có mặt hôm nay', async () => {
      await page.getByRole('button', { name: 'Thêm người tập ngoài lịch' }).click();
      await page.getByRole('dialog').getByLabel('Tìm theo tên').fill('thang');
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /Em Tháng/ })
        .click();
      await expect(page.getByRole('checkbox', { name: /Em Tháng/ })).toBeChecked();
    });
    await step('Mở hồ sơ → lịch tháng 12 ghi 2 buổi', async () => {
      await page.getByRole('link', { name: 'Mở hồ sơ Em Tháng' }).click();
      await expect(page.locator('.calendar-head')).toContainText('2 buổi');
    });
  },
);
