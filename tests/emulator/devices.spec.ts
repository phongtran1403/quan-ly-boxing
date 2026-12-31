import { expect } from '@playwright/test';
import { member, pack } from '../builders';
import { given, step } from '../case';
import { addMember, rowOf, tickOf } from '../screen';
import { createLogin, resetServer, seed } from './emulator';
import { openDevice, openGym, openPhones, OWNER, PASSWORD, signIn, test } from './gym';

const ticket = {
  members: [member({ name: 'Anh Vé' })],
  packages: [pack({ totalSessions: 12, endOn: '2027-01-10' })],
};

test(
  'VT-12 HLV tích vé trên máy mình, máy quản trị thấy ngay',
  given('Quản trị và Thầy Thử cùng đang mở ứng dụng, Anh Vé còn 12 buổi'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, ticket);
    await step('HLV tích Anh Vé ở Hôm nay → còn 11 buổi', async () => {
      await tickOf(trainer, 'Anh Vé').click();
      await expect(tickOf(trainer, 'Anh Vé')).toContainText('Còn 11 buổi');
    });
    await step('Nhìn máy quản trị → tự hiện đã tích, còn 11 buổi', async () => {
      await expect(tickOf(admin, 'Anh Vé')).toBeChecked();
      await expect(tickOf(admin, 'Anh Vé')).toContainText('Còn 11 buổi');
    });
    await step('Quản trị bỏ tích → máy HLV cũng về 12 buổi', async () => {
      await tickOf(admin, 'Anh Vé').click();
      await expect(tickOf(trainer, 'Anh Vé')).not.toBeChecked();
      await expect(tickOf(trainer, 'Anh Vé')).toContainText('Còn 12 buổi');
    });
  },
);

test(
  'VT-13 Hai máy cùng tích một khách trong ngày thì chỉ trừ một buổi',
  given('Anh Vé còn 12 buổi, cả hai máy đều đang mất mạng'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, ticket);
    const phones = [admin, trainer];
    for (const phone of phones) await expect(tickOf(phone, 'Anh Vé')).toBeVisible();
    await step('Quản trị và HLV cùng tích Anh Vé → mỗi máy ghi còn 11 buổi', async () => {
      for (const phone of phones) {
        await phone.context().setOffline(true);
        await tickOf(phone, 'Anh Vé').click();
        await expect(tickOf(phone, 'Anh Vé')).toContainText('Còn 11 buổi');
      }
    });
    await step(
      'Có mạng lại, đợi đồng bộ xong → cả hai máy vẫn 11 buổi, không phải 10',
      async () => {
        for (const phone of phones) {
          await phone.context().setOffline(false);
          await phone.goto('/#/settings/account');
        }
        for (const phone of phones) {
          await expect(phone.getByText(/Đã đồng bộ lúc/)).toBeVisible({ timeout: 20_000 });
          await phone.goto('/#/');
          await expect(tickOf(phone, 'Anh Vé')).toContainText('Còn 11 buổi');
        }
      },
    );
  },
);

test(
  'CN-06 HLV cộng ngày nghỉ lễ trên máy mình',
  given('Em Thử còn hạn đến 01/01/2027. Thầy Thử có quyền Cộng ngày hàng loạt'),
  async ({ browser }) => {
    const { admin, trainer } = await openPhones(browser, {
      members: [member()],
      packages: [pack()],
    });
    await step('HLV cộng 4 ngày cho Em Thử → báo đã cộng', async () => {
      await trainer.getByRole('link', { name: 'Học viên' }).click();
      await trainer.getByRole('link', { name: 'Cộng ngày hàng loạt' }).click();
      await trainer.getByLabel('Số ngày cộng').fill('4');
      await trainer.getByLabel('Lý do').fill('Nghỉ Tết');
      await trainer.getByRole('button', { name: 'Cộng 4 ngày cho 1 người' }).click();
      await expect(trainer.getByText('Đã cộng 4 ngày cho 1 người.')).toBeVisible();
    });
    await step('Quản trị mở Học viên → Em Thử còn 6 ngày, tức đến 05/01', async () => {
      await admin.getByRole('link', { name: 'Học viên' }).click();
      await expect(rowOf(admin, 'Em Thử')).toContainText('Còn 6 ngày');
    });
  },
);

test(
  'CD-04 Ghi lúc mất mạng thì tự gửi khi có mạng, máy khác nhận đủ',
  given('Quản trị đăng nhập trên hai điện thoại'),
  async ({ browser }) => {
    await openGym(ticket);
    const [first, second] = [await openDevice(browser), await openDevice(browser)];
    await signIn(first, OWNER);
    await signIn(second, OWNER);
    await first.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await first.reload();
    await expect(tickOf(first, 'Anh Vé')).toBeVisible();

    await step('Máy một mất mạng, đóng rồi mở lại → vẫn vào sổ, không bắt đăng nhập', async () => {
      await first.context().setOffline(true);
      await first.reload();
      await expect(tickOf(first, 'Anh Vé')).toBeVisible();
    });
    await step('Máy một thêm Em Mới → Tài khoản ghi còn thay đổi chờ gửi', async () => {
      await addMember(first, 'Em Mới');
      await first.goto('/#/settings/account');
      await expect(first.getByText('Mất mạng, 1 thay đổi chờ gửi')).toBeVisible();
    });
    await step('Máy một có mạng lại → máy hai tự có Em Mới', async () => {
      await first.context().setOffline(false);
      await expect(first.getByText(/Đã đồng bộ lúc/)).toBeVisible({ timeout: 20_000 });
      await second.goto('/#/members');
      await expect(rowOf(second, 'Em Mới')).toBeVisible();
    });
  },
);

test(
  'CD-05 Nâng cấp từ bản 1.x thì sổ cũ trên máy chủ còn nguyên',
  given('Máy chủ có sổ của bản 1.x: Học Viên Cũ và hoa hồng tháng 9 đã nhận'),
  async ({ browser }) => {
    await resetServer();
    const uid = await createLogin(OWNER, PASSWORD);
    const meta = { updatedAt: 1, deleted: 0 };
    const old = {
      members: {
        ...{ id: 'm1', name: 'Học Viên Cũ', phone: '', birthday: null, schedule: {} },
        ...{ scheduleNote: '', goal: '', note: '', starred: false, archived: false },
      },
      revenues: {
        ...{ id: 'r1', month: '2026-09', payer: 'Học Viên Cũ', memberId: 'm1', packageId: null },
        ...{ amount: 1_000_000, rate: 0.3, note: '', order: 0 },
      },
      payrolls: {
        ...{ id: '2026-09', workedDays: 15, totalDays: 30, paid: true },
        adjustments: [{ label: 'Đi chơi', amount: -50_000 }],
      },
    };
    for (const [table, data] of Object.entries(old))
      await seed(`users/${uid}/records/${table}__${data.id}`, {
        ...{ table, id: data.id, updatedAt: meta.updatedAt, data: { ...data, ...meta } },
        syncedAt: new Date(),
      });

    const check = async () => {
      const page = await openDevice(browser);
      await signIn(page, OWNER);
      await page.goto('/#/members');
      await expect(rowOf(page, 'Học Viên Cũ')).toBeVisible();
      await page.goto('/#/income');
      const month = page.getByRole('button', { name: /Tháng 9\/2026/ });
      await expect(month).toContainText('100.000 đ');
      await expect(month).toContainText('Đã nhận');
    };
    await step('Đăng nhập bằng bản mới → còn Học Viên Cũ, tháng 9 vẫn 100.000, đã nhận', check);
    // Máy thứ hai chỉ đọc chỗ chứa mới, nên thấy được nghĩa là dữ liệu cũ đã được chuyển sang.
    await step('Đăng nhập trên máy thứ hai → cũng thấy đủ như vậy', check);
  },
);
