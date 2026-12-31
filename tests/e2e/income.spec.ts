import { expect } from '@playwright/test';
import { FIRST_COACH_ID } from '../../src/domain/defaults';
import { coach, member, pack, payroll, revenue } from '../builders';
import { given, step } from '../case';
import { addMember, netAmount, paidSwitch, savePayment, showCoach } from '../screen';
import { openBook, test } from './book';

const coaches = [
  coach({ id: FIRST_COACH_ID, name: 'Thầy Một', order: 0 }),
  coach({ name: 'Thầy Hai' }),
];

test(
  'HL-01 Khách đóng tiền gán cho HLV nào thì vào sổ của HLV đó',
  given('Phòng tập có Thầy Một và Thầy Hai, chưa ai có doanh thu'),
  async ({ page }) => {
    await openBook(page, { coaches });
    await step('Ghi đóng tiền 1.200.000, hoa hồng của Thầy Hai, tỉ lệ 40% → lưu được', async () => {
      await addMember(page, 'Anh Mẫu');
      await page.getByLabel('Giá gói').fill('1200000');
      await page.getByLabel('Hoa hồng của').selectOption('Thầy Hai');
      await page.getByLabel('Tỉ lệ hoa hồng').fill('40');
      await savePayment(page, 'Anh Mẫu');
    });
    await step('Mở Hoa hồng → Thầy Hai 480.000, Thầy Một 0', async () => {
      await page.goto('/#/income');
      await expect(page.getByRole('button', { name: /Thầy Hai/ }).last()).toContainText(
        '480.000 đ',
      );
      await expect(page.getByRole('button', { name: /Thầy Một/ }).last()).toContainText('0 đ');
    });
    await step('Bấm tên Thầy Hai → thấy khoản thu của Anh Mẫu', async () => {
      await showCoach(page, 'Thầy Hai');
      await expect(page.getByRole('link', { name: /Anh Mẫu/ })).toContainText('40% = 480.000 đ');
    });
  },
);

test(
  'HL-02 Ghi nhầm HLV thì chuyển khoản thu sang người khác',
  given('Khoản thu 1.200.000 của Em Thử đang ở sổ Thầy Một'),
  async ({ page }) => {
    await openBook(page, { coaches, revenues: [revenue()] });
    await step(
      'Mở khoản thu, đổi Huấn luyện viên thành Thầy Hai rồi lưu → báo đã lưu',
      async () => {
        await page.goto('/#/income');
        await showCoach(page, 'Thầy Một');
        await page.getByRole('link', { name: /Em Thử/ }).click();
        await page.getByLabel('Huấn luyện viên').selectOption('Thầy Hai');
        await page.getByRole('button', { name: 'Lưu khoản thu' }).click();
        await expect(page.getByText('Đã lưu khoản thu.')).toBeVisible();
      },
    );
    await step('Xem lại hai sổ → chỉ Thầy Hai có khoản này, không bị ghi hai lần', async () => {
      await expect(netAmount(page)).toHaveText('0 đ');
      await showCoach(page, 'Tất cả');
      await expect(netAmount(page)).toHaveText('360.000 đ');
      await showCoach(page, 'Thầy Hai');
      await expect(page.getByRole('link', { name: /Em Thử/ })).toHaveCount(1);
    });
  },
);

test(
  'HL-03 Hoa hồng tính đúng khi giảm giá và khi HLV không làm đủ tháng',
  given('Sổ trống'),
  async ({ page }) => {
    await step('Bán gói 1.200.000, giảm 15% → thực thu 1.020.000, hoa hồng 306.000', async () => {
      await addMember(page, 'Anh Mẫu');
      await page.getByLabel('Giá gói').fill('1200000');
      await page.getByLabel('Giảm giá').fill('15');
      await expect(page.getByLabel('Thực thu')).toHaveValue('1.020.000');
      await savePayment(page, 'Anh Mẫu');
      await page.goto('/#/income');
      await expect(netAmount(page)).toHaveText('306.000 đ');
    });
    await step('Bấm Đủ tháng, ghi làm 15 trên 30 ngày → hoa hồng còn 153.000', async () => {
      await page.getByRole('link', { name: 'Đủ tháng' }).click();
      await page.getByLabel('Tính hoa hồng theo ngày công').check();
      await page.getByLabel('Số ngày làm').fill('15');
      await page.getByLabel('Số ngày của tháng').fill('30');
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(netAmount(page)).toHaveText('153.000 đ');
    });
  },
);

test(
  'HL-04 Hoàn tiền cho khách thì trừ vào hoa hồng',
  given('Tháng này có khoản thu 1.200.000, hoa hồng 360.000'),
  async ({ page }) => {
    await openBook(page, { revenues: [revenue()] });
    await step(
      'Thêm khoản thu 200.000, bật Hoàn tiền cho khách → hoa hồng còn 300.000',
      async () => {
        await page.goto('/#/income');
        await page.getByRole('link', { name: 'Thêm khoản thu' }).click();
        await page.getByLabel('Tên ghi trong sổ').fill('Em Thử hoàn tiền');
        await page.getByLabel('Số tiền').fill('200000');
        await page.getByLabel('Hoàn tiền cho khách').check();
        await page.getByRole('button', { name: 'Lưu khoản thu' }).click();
        await expect(netAmount(page)).toHaveText('300.000 đ');
      },
    );
  },
);

test(
  'KT-01 HLV chưa có tài khoản thì khoản trừ tính luôn',
  given('HLV chưa có tài khoản, hoa hồng tháng này 3.600.000'),
  async ({ page }) => {
    await openBook(page, { revenues: [revenue({ amount: 12_000_000 })] });
    await step('Thêm khoản trừ Đi Sapa 1.000.000 → còn 2.600.000', async () => {
      await page.goto('/#/income');
      await page.getByRole('link', { name: 'Thêm khoản chi, khoản trừ' }).click();
      await page.getByLabel('Nội dung').fill('Đi Sapa');
      await page.getByLabel('Số tiền').fill('1000000');
      await expect(page.getByText('Lưu xong là tính luôn vào tiền tháng.')).toBeVisible();
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(netAmount(page)).toHaveText('2.600.000 đ');
    });
    await step('Mở lại khoản trừ, sửa thành 500.000 → còn 3.100.000', async () => {
      await page.getByRole('link', { name: /Đi Sapa/ }).click();
      await page.getByLabel('Số tiền').fill('500000');
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(netAmount(page)).toHaveText('3.100.000 đ');
    });
    await step('Mở lại khoản trừ, bấm Xoá → về 3.600.000', async () => {
      await page.getByRole('link', { name: /Đi Sapa/ }).click();
      await page.getByRole('button', { name: 'Xoá khoản này' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá khoản này' }).click();
      await expect(netAmount(page)).toHaveText('3.600.000 đ');
    });
  },
);

test(
  'NT-01 Tích đã nhận tiền thì hỏi lại, xác nhận rồi thì khoá cả tháng',
  given('Tháng này có khoản thu 1.200.000 và khoản trừ đã duyệt'),
  async ({ page }) => {
    await openBook(page, { revenues: [revenue()] });
    await page.goto('/#/income');
    await page.getByRole('link', { name: 'Thêm khoản chi, khoản trừ' }).click();
    await page.getByLabel('Nội dung').fill('Ứng trước');
    await page.getByLabel('Số tiền').fill('60000');
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await expect(netAmount(page)).toHaveText('300.000 đ');

    await step(
      'Bấm Đã nhận tiền hoa hồng → hiện hộp hỏi lại, ghi rõ tháng và số tiền',
      async () => {
        await paidSwitch(page).click();
        await expect(page.getByRole('dialog')).toContainText('Chắc chắn đã nhận đủ tiền?');
        await expect(page.getByRole('dialog')).toContainText('Tháng 12/2026: 300.000 đ.');
      },
    );
    await step('Bấm Quay lại → chưa tích', async () => {
      await page.getByRole('dialog').getByRole('button', { name: 'Quay lại' }).click();
      await expect(paidSwitch(page)).not.toBeChecked();
    });
    await step('Bấm lại, chọn Đã nhận đủ tiền → được tích, ghi ngày xác nhận', async () => {
      await paidSwitch(page).click();
      await page.getByRole('button', { name: 'Đã nhận đủ tiền' }).click();
      await expect(paidSwitch(page)).toBeChecked();
      await expect(page.getByText('Xác nhận ngày 30/12/2026.')).toBeVisible();
    });
    await step('Xem cả tháng → không thêm, không sửa được khoản nào', async () => {
      await expect(page.getByRole('link', { name: 'Thêm khoản thu' })).toBeHidden();
      await expect(page.getByRole('link', { name: 'Đủ tháng' })).toBeHidden();
      for (const name of [/Em Thử/, /Ứng trước/]) {
        await expect(page.getByRole('main').getByText(name)).toBeVisible();
        await expect(page.getByRole('link', { name })).toBeHidden();
      }
    });
    await step('Quản trị tắt, chọn Mở lại tháng này → sửa được trở lại', async () => {
      await paidSwitch(page).click();
      await page.getByRole('button', { name: 'Mở lại tháng này' }).click();
      await expect(paidSwitch(page)).not.toBeChecked();
      await expect(page.getByRole('link', { name: /Ứng trước/ })).toBeVisible();
    });
  },
);

test(
  'NT-02 Khách đóng tiền vào tháng đã nhận tiền thì hoa hồng sang tháng sau',
  given('Tháng 12 đã nhận tiền 360.000'),
  async ({ page }) => {
    await openBook(page, {
      members: [member()],
      packages: [pack()],
      revenues: [revenue()],
      payrolls: [payroll({ paid: true, paidOn: '2026-12-29', paidAmount: 360_000 })],
    });
    await step('Ghi gia hạn ngày 30/12 → ứng dụng báo tính hoa hồng tháng 1/2027', async () => {
      await page.goto('/#/members/m1');
      await page.getByRole('link', { name: 'Gia hạn' }).click();
      await expect(page.getByLabel('Tính hoa hồng tháng 1/2027')).toBeChecked();
      await page.getByRole('button', { name: 'Ghi đóng tiền' }).click();
      await expect(page.getByText('Đã ghi đóng tiền cho Em Thử.')).toBeVisible();
    });
    await step('Mở Hoa hồng → tháng 12 vẫn 360.000, tháng 1 có 360.000 mới', async () => {
      await page.goto('/#/income');
      await expect(netAmount(page)).toHaveText('360.000 đ');
      await expect(page.getByText('1 khoản', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Tháng sau' }).click();
      await expect(page.getByRole('heading', { name: 'Tháng 1/2027' })).toBeVisible();
      await expect(netAmount(page)).toHaveText('360.000 đ');
      await expect(paidSwitch(page)).not.toBeChecked();
    });
  },
);
