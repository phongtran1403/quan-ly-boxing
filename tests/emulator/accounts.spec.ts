import { expect } from '@playwright/test';
import { coach, member, revenue } from '../builders';
import { given, step } from '../case';
import { netAmount, rowOf } from '../screen';
import { createLogin, resetServer } from './emulator';
import {
  COACH,
  fillLogin,
  mine,
  openDevice,
  openGym,
  openPhones,
  OWNER,
  PASSWORD,
  signIn,
  signUpAsOwner,
  test,
} from './gym';

/** HLV chính có 600.000 hoa hồng, Thầy Thử có 360.000. */
const twoLedgers = {
  members: [member()],
  revenues: [
    revenue({ payer: 'Khách của HLV chính', amount: 2_000_000 }),
    revenue({ ...mine, id: 'r2', payer: 'Khách của Thầy Thử' }),
  ],
};

test(
  'HL-05 Quản trị tạo HLV kèm tài khoản, HLV đăng nhập trên máy của mình',
  given('Phòng tập mới tinh, chưa có tài khoản nào'),
  async ({ browser }) => {
    await resetServer();
    const admin = await openDevice(browser);
    await step('Chủ phòng tập nhập email, mật khẩu mới, tạo tài khoản → vào sổ trống', async () => {
      await signUpAsOwner(admin, OWNER);
      await expect(admin.getByRole('heading', { name: 'Sổ còn trống' })).toBeVisible();
    });
    await step('Vào HLV và phân quyền, thêm Thầy Thử → sang bước tạo tài khoản', async () => {
      await admin.getByRole('link', { name: 'Cài đặt' }).click();
      await admin.getByRole('link', { name: /HLV và phân quyền/ }).click();
      await admin.getByRole('link', { name: 'Thêm HLV' }).click();
      await admin.getByLabel('Tên HLV').fill('Thầy Thử');
      await admin.getByRole('button', { name: 'Tiếp tục' }).click();
      await expect(admin.getByRole('heading', { name: 'Thầy Thử' })).toBeVisible();
    });
    await step('Nhập email, mật khẩu của HLV, bấm Tạo tài khoản → báo đã tạo', async () => {
      await admin.getByLabel('Email của HLV').fill(COACH);
      await admin.getByLabel('Mật khẩu').fill(PASSWORD);
      await admin.getByRole('button', { name: 'Tạo tài khoản' }).click();
      await expect(admin.getByText('Đã tạo tài khoản cho Thầy Thử.')).toBeVisible();
      await expect(admin.getByRole('button', { name: 'Lưu phân quyền' })).toBeVisible();
    });
    const trainer = await openDevice(browser);
    await step('HLV đăng nhập trên máy khác → vào được, đúng tên mình', async () => {
      await signIn(trainer, COACH);
      await expect(trainer.getByRole('heading', { name: 'Chưa có học viên' })).toBeVisible();
      await trainer.goto('/#/settings/account');
      await expect(trainer.getByText('HLV Thầy Thử')).toBeVisible();
    });
  },
);

test(
  'HL-06 HLV chỉ thấy hoa hồng của mình',
  given('Tháng này HLV chính có 600.000 hoa hồng, Thầy Thử có 360.000'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, twoLedgers);
    await step('Quản trị mở Hoa hồng → thấy cả hai người, tổng 960.000', async () => {
      await admin.getByRole('link', { name: 'Hoa hồng' }).click();
      await expect(netAmount(admin)).toHaveText('960.000 đ');
      await expect(rowOf(admin, 'HLV chính')).toContainText('600.000 đ');
      await expect(rowOf(admin, 'Thầy Thử')).toContainText('360.000 đ');
    });
    await step('Thầy Thử mở Hoa hồng → chỉ có 360.000 và khách của mình', async () => {
      await trainer.getByRole('link', { name: 'Hoa hồng' }).click();
      await expect(netAmount(trainer)).toHaveText('360.000 đ');
      await expect(trainer.getByText('Khách của Thầy Thử')).toBeVisible();
      await expect(trainer.getByText('HLV chính')).toHaveCount(0);
      await expect(trainer.getByText('Phòng tập giữ lại')).toHaveCount(0);
    });
  },
);

test(
  'HL-07 Gõ sai mật khẩu, quên mật khẩu',
  given('Thầy Thử đã có tài khoản'),
  async ({ browser }) => {
    await openGym();
    const trainer = await openDevice(browser);
    await step('Gõ sai mật khẩu → báo Email hoặc mật khẩu không đúng', async () => {
      await fillLogin(trainer, COACH, 'sai-mat-khau');
      await trainer.getByRole('button', { name: 'Đăng nhập' }).click();
      await expect(trainer.getByText('Email hoặc mật khẩu không đúng.')).toBeVisible();
    });
    await step('Bấm Quên mật khẩu → báo đã gửi email đặt lại', async () => {
      await trainer.getByRole('button', { name: 'Quên mật khẩu' }).click();
      await expect(trainer.getByText('Đã gửi email đặt lại mật khẩu.')).toBeVisible();
    });
    await step('Gõ lại cho đúng → vào được', () => signIn(trainer, COACH));
  },
);

test(
  'HL-08 Người lạ tự đăng ký thì không thấy gì của phòng tập',
  given('Phòng tập đã có chủ và học viên'),
  async ({ browser }) => {
    await openGym(twoLedgers);
    const stranger = await openDevice(browser);
    await step('Người lạ tự tạo tài khoản → báo chưa được cấp quyền', async () => {
      await signUpAsOwner(stranger, 'la@example.com');
      await expect(
        stranger.getByRole('heading', { name: 'Tài khoản chưa được cấp quyền' }),
      ).toBeVisible();
      await expect(stranger.getByText('Em Thử')).toHaveCount(0);
    });
    await step('Bấm Đăng xuất → về màn hình đăng nhập', async () => {
      await stranger.getByRole('button', { name: 'Đăng xuất' }).click();
      await expect(stranger.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    });
  },
);

test(
  'HL-09 Mỗi HLV một email riêng',
  given('Thầy Thử đã có tài khoản. Cô Mới vừa được thêm, chưa có tài khoản'),
  async ({ browser }) => {
    await openGym({ coaches: [coach({ id: 'hlv-3', name: 'Cô Mới', order: 2 })] });
    await createLogin('cu@example.com', 'mat-khau-khac');
    const admin = await openDevice(browser);
    await signIn(admin, OWNER);
    await admin.goto('/#/settings/coaches');
    await admin.getByRole('link', { name: /Cô Mới/ }).click();
    const create = async (email: string) => {
      await admin.getByLabel('Email của HLV').fill(email);
      await admin.getByLabel('Mật khẩu').fill(PASSWORD);
      await admin.getByRole('button', { name: 'Tạo tài khoản' }).click();
    };
    await step('Dùng email của Thầy Thử → báo đang là tài khoản của HLV khác', async () => {
      await create(COACH);
      await expect(admin.getByText('Email này đang là tài khoản của HLV khác.')).toBeVisible();
    });
    await step('Dùng email của chính quản trị → báo mỗi HLV cần một email riêng', async () => {
      await create(OWNER);
      await expect(admin.getByText('Đây là email của chính bạn.')).toBeVisible();
    });
    await step('Dùng email đã đăng ký với mật khẩu khác → báo hãy dùng email khác', async () => {
      await create('cu@example.com');
      await expect(admin.getByText('Hãy dùng email khác.')).toBeVisible();
    });
    await step('Dùng email mới → tạo được', async () => {
      await create('moi@example.com');
      await expect(admin.getByText('Đã tạo tài khoản cho Cô Mới.')).toBeVisible();
    });
  },
);

test(
  'HL-10 Đăng xuất thì máy sạch, người sau không thấy sổ của người trước',
  given('Quản trị đang đăng nhập trên một máy dùng chung'),
  async ({ browser }) => {
    await openGym(twoLedgers);
    const shared = await openDevice(browser);
    await signIn(shared, OWNER);
    await shared.goto('/#/income');
    await expect(netAmount(shared)).toHaveText('960.000 đ');
    await step('Quản trị bấm Đăng xuất → hỏi lại, rồi về màn hình đăng nhập', async () => {
      await shared.goto('/#/settings/account');
      await shared.getByRole('button', { name: 'Đăng xuất' }).click();
      const dialog = shared.getByRole('dialog');
      await expect(dialog).toContainText('Đăng xuất khỏi máy này?');
      await dialog.getByRole('button', { name: 'Đăng xuất' }).click();
      await expect(shared.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    });
    await step('Thầy Thử đăng nhập trên máy đó → vào Hôm nay, chỉ thấy sổ của mình', async () => {
      await signIn(shared, COACH);
      await shared.getByRole('link', { name: 'Hoa hồng' }).click();
      await expect(netAmount(shared)).toHaveText('360.000 đ');
      await expect(shared.getByText('HLV chính')).toHaveCount(0);
    });
  },
);

test(
  'HL-11 Máy mới đăng nhập không báo nhầm là sổ trống',
  given('Phòng tập đã có học viên. Quản trị cầm một điện thoại mới'),
  async ({ browser }) => {
    await openGym(twoLedgers);
    const phone = await openDevice(browser);
    await step('Đăng nhập → không lúc nào hiện Sổ còn trống, vào là thấy khách', async () => {
      await phone.evaluate(() => {
        const { body } = document;
        new MutationObserver(() => {
          if (body.innerText.includes('Sổ còn trống')) body.dataset.lookedEmpty = '';
        }).observe(body, { childList: true, subtree: true });
      });
      await signIn(phone, OWNER);
      await phone.goto('/#/members/m1');
      await expect(phone.getByRole('heading', { name: 'Em Thử' })).toBeVisible();
      await expect(phone.locator('body')).not.toHaveAttribute('data-looked-empty');
    });
  },
);

test(
  'HL-12 Bàn phím tiếng Việt tự thêm dấu vào email, mật khẩu thì nhắc sửa',
  given('Cô Mới chưa có tài khoản'),
  async ({ browser }) => {
    await openGym({ coaches: [coach({ id: 'hlv-3', name: 'Cô Mới', order: 2 })] });
    const phone = await openDevice(browser);
    const warning = phone.getByText('Đang có chữ bị thêm dấu, hãy sửa lại.');
    await step('Email đăng nhập thành chủ@ẽample.com → nhắc sửa, chưa cho bấm', async () => {
      await fillLogin(phone, 'chủ@ẽample.com');
      await expect(warning).toBeVisible();
      await expect(phone.getByRole('button', { name: 'Đăng nhập' })).toBeDisabled();
    });
    await step('Sửa lại cho đúng → vào được', async () => {
      await signIn(phone, OWNER);
    });
    const create = phone.getByRole('button', { name: 'Tạo tài khoản' });
    await step(
      'Tạo tài khoản cho Cô Mới với mật khẩu có dấu → nhắc sửa, chưa cho tạo',
      async () => {
        await phone.goto('/#/settings/coaches/hlv-3');
        await phone.getByLabel('Email của HLV').fill('moi@example.com');
        await phone.getByLabel('Mật khẩu').fill('bõing 2027');
        await expect(warning).toBeVisible();
        await expect(create).toBeDisabled();
      },
    );
    await step('Sửa mật khẩu thành không dấu → tạo được', async () => {
      await phone.getByLabel('Mật khẩu').fill('boxing 2027');
      await expect(warning).toHaveCount(0);
      await create.click();
      await expect(phone.getByText('Đã tạo tài khoản cho Cô Mới.')).toBeVisible();
    });
  },
);
