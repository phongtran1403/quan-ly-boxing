import { expect, type Page } from '@playwright/test';
import { adjustment, member, revenue } from '../builders';
import { given, step } from '../case';
import { netAmount, paidSwitch, rowOf, showCoach } from '../screen';
import { mine, openPhones, test } from './gym';

/** Khoản thu cho Thầy Thử đúng 360.000 hoa hồng. */
const revenues = [revenue(mine)];
const members = [member()];
const expense = adjustment(mine);
const sapa = adjustment({
  ...mine,
  ...{ id: 'a2', kind: 'deduction', label: 'Đi Sapa', amount: 1_000_000 },
});

const approve = (page: Page) => page.getByRole('button', { name: 'Duyệt', exact: true }).click();
const reject = (page: Page) => page.getByRole('button', { name: 'Từ chối' }).click();

/** Mở sổ hoa hồng của Thầy Thử. HLV chỉ có một sổ nên không phải chọn. */
async function openLedger(page: Page, isAdmin = false) {
  await page.getByRole('link', { name: 'Hoa hồng' }).click();
  if (isAdmin) await showCoach(page, 'Thầy Thử');
}

async function fillAdjustment(page: Page, label: string, amount: string) {
  await page.getByLabel('Nội dung').fill(label);
  await page.getByLabel('Số tiền').fill(amount);
}

test(
  'KC-01 Khoản chi của HLV chỉ tính vào tiền khi quản trị duyệt',
  given('Hoa hồng tháng này của Thầy Thử là 360.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, { members, revenues });
    await step('HLV gửi khoản chi Mua băng tay 200.000 → Chờ duyệt, tiền vẫn 360.000', async () => {
      await openLedger(trainer);
      await trainer.getByRole('link', { name: 'Thêm khoản chi' }).click();
      await fillAdjustment(trainer, 'Mua băng tay', '200000');
      await trainer.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(rowOf(trainer, 'Mua băng tay')).toContainText('Chờ duyệt');
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
    });
    await step('Quản trị mở Hôm nay → có mục Chờ bạn duyệt, ghi tên Thầy Thử', async () => {
      await expect(admin.getByRole('heading', { name: 'Chờ bạn duyệt' })).toBeVisible();
      await expect(rowOf(admin, 'Mua băng tay')).toContainText('Thầy Thử');
    });
    await step('Quản trị bấm Duyệt → máy HLV tự lên 560.000', async () => {
      await approve(admin);
      await expect(rowOf(trainer, 'Mua băng tay')).toContainText('Đã duyệt');
      await expect(netAmount(trainer)).toHaveText('560.000 đ');
    });
  },
);

test(
  'KC-02 Quản trị từ chối thì không tính, HLV sửa rồi gửi lại được',
  given('Thầy Thử đã gửi khoản chi Mua băng tay 200.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, {
      ...{ members, revenues },
      adjustments: [expense],
    });
    await openLedger(trainer);
    await step('Quản trị bấm Từ chối → máy HLV hiện Bị từ chối, tiền vẫn 360.000', async () => {
      await reject(admin);
      await expect(rowOf(trainer, 'Mua băng tay')).toContainText('Bị từ chối');
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
    });
    await step('HLV sửa thành 150.000 rồi gửi lại → quản trị thấy 150.000 chờ duyệt', async () => {
      await trainer.getByRole('link', { name: /Mua băng tay/ }).click();
      await trainer.getByLabel('Số tiền').fill('150000');
      await trainer.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(rowOf(admin, 'Mua băng tay')).toContainText('150.000 đ');
      await expect(admin.getByRole('button', { name: 'Duyệt', exact: true })).toBeVisible();
    });
  },
);

test(
  'KC-03 HLV sửa, xoá được khoản chưa duyệt; duyệt rồi thì không',
  given('Thầy Thử có khoản Mua băng tay đang chờ và khoản Mua nước đã duyệt'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, {
      ...{ members, revenues },
      adjustments: [
        expense,
        adjustment({ ...mine, id: 'a3', label: 'Mua nước', amount: 50_000, status: 'approved' }),
      ],
    });
    await openLedger(trainer);
    await step('HLV sửa khoản đang chờ thành 250.000 → quản trị thấy 250.000', async () => {
      await trainer.getByRole('link', { name: /Mua băng tay/ }).click();
      await trainer.getByLabel('Số tiền').fill('250000');
      await trainer.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(rowOf(admin, 'Mua băng tay')).toContainText('250.000 đ');
    });
    await step('HLV xoá khoản đó → mục Chờ bạn duyệt của quản trị tự mất', async () => {
      await trainer.getByRole('link', { name: /Mua băng tay/ }).click();
      await trainer.getByRole('button', { name: 'Xoá khoản này' }).click();
      await trainer.getByRole('dialog').getByRole('button', { name: 'Xoá khoản này' }).click();
      await expect(admin.getByRole('heading', { name: 'Chờ bạn duyệt' })).toBeHidden();
    });
    await step('HLV bấm vào khoản Mua nước đã duyệt → không mở ra sửa được', async () => {
      await expect(rowOf(trainer, 'Mua nước')).toContainText('Đã duyệt');
      await expect(trainer.getByRole('link', { name: /Mua nước/ })).toHaveCount(0);
    });
  },
);

test(
  'KC-04 Khoản chi thiếu số tiền thì không gửi',
  given('Thầy Thử đang ghi khoản chi mới'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, { members, revenues });
    await openLedger(trainer);
    await trainer.getByRole('link', { name: 'Thêm khoản chi' }).click();
    await step('Ghi nội dung, bỏ trống số tiền, bấm Gửi duyệt → nhắc ghi đủ', async () => {
      await trainer.getByLabel('Nội dung').fill('Mua băng tay');
      await trainer.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(trainer.getByText('Hãy ghi nội dung và số tiền.')).toBeVisible();
    });
    await step('Quản trị xem Hôm nay → không có gì chờ duyệt', async () => {
      await expect(admin.getByRole('heading', { name: 'Chờ bạn duyệt' })).toBeHidden();
    });
  },
);

test(
  'KC-05 Gửi khoản chi lúc mất mạng thì tự lên khi có mạng',
  given('Máy của Thầy Thử đang mở ứng dụng thì mất mạng'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, { members, revenues });
    await openLedger(trainer);
    await expect(netAmount(trainer)).toHaveText('360.000 đ');
    await step('HLV gửi khoản chi lúc mất mạng → vẫn lưu trên máy, chờ gửi', async () => {
      await trainer.context().setOffline(true);
      await trainer.getByRole('link', { name: 'Thêm khoản chi' }).click();
      await fillAdjustment(trainer, 'Mua băng tay', '200000');
      await trainer.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(rowOf(trainer, 'Mua băng tay')).toContainText('Chờ duyệt');
      await trainer.goto('/#/settings/account');
      await expect(trainer.getByText('Mất mạng, 1 thay đổi chờ gửi')).toBeVisible();
    });
    await step('Có mạng lại → quản trị tự thấy khoản chờ duyệt', async () => {
      await trainer.context().setOffline(false);
      await expect(rowOf(admin, 'Mua băng tay')).toBeVisible({ timeout: 20_000 });
      await expect(trainer.getByText(/Đã đồng bộ lúc/)).toBeVisible();
    });
  },
);

test(
  'KT-02 Khoản trừ đi Sapa 1 triệu chỉ bị trừ khi HLV duyệt',
  given('Hoa hồng tháng này của Thầy Thử là 3.600.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, {
      members,
      revenues: [revenue({ ...mine, amount: 12_000_000 })],
    });
    await openLedger(admin, true);
    await step('Quản trị thêm khoản trừ Đi Sapa 1.000.000 → tiền vẫn 3.600.000', async () => {
      await admin.getByRole('link', { name: 'Thêm khoản chi, khoản trừ' }).click();
      await fillAdjustment(admin, 'Đi Sapa', '1000000');
      await expect(admin.getByText('Thầy Thử phải duyệt thì mới bị trừ.')).toBeVisible();
      await admin.getByRole('button', { name: 'Gửi duyệt' }).click();
      await expect(rowOf(admin, 'Đi Sapa')).toContainText('Chờ duyệt');
      await expect(admin.getByRole('button', { name: 'Duyệt', exact: true })).toBeHidden();
      await expect(netAmount(admin)).toHaveText('3.600.000 đ');
    });
    await step('HLV bấm Duyệt ở mục Chờ bạn duyệt → cả hai máy còn 2.600.000', async () => {
      await expect(trainer.getByRole('heading', { name: 'Chờ bạn duyệt' })).toBeVisible();
      await approve(trainer);
      await expect(netAmount(admin)).toHaveText('2.600.000 đ');
      await openLedger(trainer);
      await expect(netAmount(trainer)).toHaveText('2.600.000 đ');
    });
  },
);

test(
  'KT-03 HLV từ chối khoản trừ thì không bị trừ',
  given('Hoa hồng 360.000, khoản trừ Đi Sapa 1.000.000 đang chờ Thầy Thử trả lời'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, {
      ...{ members, revenues },
      adjustments: [sapa],
    });
    await openLedger(admin, true);
    await step('HLV bấm Từ chối → quản trị thấy Bị từ chối, tiền vẫn 360.000', async () => {
      await reject(trainer);
      await expect(rowOf(admin, 'Đi Sapa')).toContainText('Bị từ chối');
      await expect(netAmount(admin)).toHaveText('360.000 đ');
    });
    await step('HLV mở Hoa hồng → cũng 360.000', async () => {
      await openLedger(trainer);
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
    });
  },
);

test(
  'KT-04 HLV không tự sửa được khoản trừ',
  given('Khoản trừ Đi Sapa 1.000.000 đang chờ Thầy Thử trả lời'),
  async ({ browser }) => {
    const { trainer } = await openPhones(browser, {
      ...{ members, revenues },
      adjustments: [sapa],
    });
    await openLedger(trainer);
    await step('HLV xem khoản trừ → chỉ có Duyệt và Từ chối, không mở ra sửa được', async () => {
      await expect(rowOf(trainer, 'Đi Sapa').getByRole('button')).toHaveText(['Từ chối', 'Duyệt']);
      await expect(trainer.getByRole('link', { name: /Đi Sapa/ })).toHaveCount(0);
    });
    await step('HLV gõ thẳng địa chỉ trang sửa → bị đưa về Hoa hồng', async () => {
      await trainer.goto('/#/income/adjustment/a2');
      await expect(trainer).toHaveURL(/#\/income$/);
    });
  },
);

test(
  'NT-03 HLV xác nhận đã nhận tiền, chỉ quản trị mở lại được',
  given('Hoa hồng tháng này của Thầy Thử là 360.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, { members, revenues });
    await openLedger(admin, true);
    await openLedger(trainer);
    await step('Quản trị xem công tắc Đã nhận tiền → không tích thay HLV được', async () => {
      await expect(paidSwitch(admin)).toBeDisabled();
      await expect(admin.getByText('Chờ Thầy Thử xác nhận.')).toBeVisible();
    });
    await step('HLV tích, chọn Đã nhận đủ tiền → máy HLV khoá lại', async () => {
      await paidSwitch(trainer).click();
      await expect(trainer.getByRole('dialog')).toContainText('Chắc chắn đã nhận đủ tiền?');
      await trainer.getByRole('button', { name: 'Đã nhận đủ tiền' }).click();
      await expect(paidSwitch(trainer)).toBeChecked();
      await expect(paidSwitch(trainer)).toBeDisabled();
      await expect(trainer.getByText('Muốn sửa thì nhờ quản trị mở lại.')).toBeVisible();
    });
    await step('Máy quản trị → tự hiện đã nhận, không thêm được khoản thu', async () => {
      await expect(paidSwitch(admin)).toBeChecked();
      await expect(admin.getByRole('link', { name: 'Thêm khoản thu' })).toBeHidden();
    });
    await step('Quản trị tắt, chọn Mở lại tháng này → HLV tích lại được', async () => {
      await paidSwitch(admin).click();
      await admin.getByRole('button', { name: 'Mở lại tháng này' }).click();
      await expect(paidSwitch(trainer)).not.toBeChecked();
      await expect(paidSwitch(trainer)).toBeEnabled();
    });
  },
);

test(
  'NT-04 Còn khoản trừ chưa trả lời thì chưa xác nhận nhận tiền được',
  given('Hoa hồng 360.000, khoản trừ Ứng trước 60.000 đang chờ Thầy Thử trả lời'),
  async ({ browser }) => {
    const { trainer } = await openPhones(browser, {
      ...{ members, revenues },
      adjustments: [adjustment({ ...sapa, label: 'Ứng trước', amount: 60_000 })],
    });
    await openLedger(trainer);
    await step('HLV tích Đã nhận tiền → báo còn 1 khoản chờ bạn duyệt, chưa tích', async () => {
      await paidSwitch(trainer).click();
      await expect(trainer.getByText('Còn 1 khoản chờ bạn duyệt.')).toBeVisible();
      await expect(paidSwitch(trainer)).not.toBeChecked();
    });
    await step('HLV duyệt rồi tích lại → hộp hỏi ghi đúng 300.000, xác nhận được', async () => {
      await approve(trainer);
      await expect(netAmount(trainer)).toHaveText('300.000 đ');
      await paidSwitch(trainer).click();
      await expect(trainer.getByRole('dialog')).toContainText('Tháng 12/2026: 300.000 đ.');
      await trainer.getByRole('button', { name: 'Đã nhận đủ tiền' }).click();
      await expect(paidSwitch(trainer)).toBeChecked();
    });
  },
);

test(
  'NT-05 Khoản chi duyệt sau khi đã nhận tiền thì tính sang tháng sau',
  given('Hoa hồng 360.000, khoản chi Mua băng tay 200.000 đang chờ quản trị duyệt'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, {
      ...{ members, revenues },
      adjustments: [expense],
    });
    await openLedger(trainer);
    await step('HLV tích Đã nhận tiền → hộp hỏi báo khoản chờ sẽ sang tháng sau', async () => {
      await paidSwitch(trainer).click();
      await expect(trainer.getByRole('dialog')).toContainText(
        'Còn 1 khoản chờ duyệt, nếu được duyệt sẽ tính vào tháng sau.',
      );
      await trainer.getByRole('button', { name: 'Đã nhận đủ tiền' }).click();
      await expect(paidSwitch(trainer)).toBeChecked();
    });
    await step('Quản trị duyệt khoản chi → tháng 12 vẫn 360.000', async () => {
      await openLedger(admin, true);
      await expect(paidSwitch(admin)).toBeChecked();
      await approve(admin);
      await expect(rowOf(trainer, 'Mua băng tay')).toHaveCount(0);
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
    });
    await step('HLV mở tháng 1/2027 → có 200.000 của khoản chi', async () => {
      await trainer.getByRole('button', { name: 'Tháng sau' }).click();
      await expect(rowOf(trainer, 'Mua băng tay')).toContainText('Đã duyệt');
      await expect(netAmount(trainer)).toHaveText('200.000 đ');
    });
  },
);
