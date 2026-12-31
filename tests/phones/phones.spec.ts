import { expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { monthOf, toISODate } from '../../src/domain/dates';
import { member, revenue } from '../builders';
import { given } from '../case';
import { read } from '../emulator/emulator';
import { COACH, COACH_ID, mine, openGym, PASSWORD } from '../emulator/gym';
import { APP_URL, test } from './fixtures';
import type { Phone } from './phone';
import { pick, type Shown } from './screen';

/** Đúng nguyên dòng chữ, vì phần hướng dẫn cài trong ứng dụng cũng nhắc tên các nút này. */
const iosButton = (label: string) => `**/XCUIElementTypeButton[\`label == "${label}"\`]`;
const iosCell = (query: string) => `**/XCUIElementTypeCell[\`${query}\`]`;

const fieldOf = (phone: Phone, label: string) =>
  phone.until(`ô ${label}`, (screen) => pick(screen, label, 'field'));

/** Bấm vào ô thì mở ra đúng loại bàn phím. */
const expectKeyboard = (phone: Phone, field: string, kind: 'chữ' | 'email' | 'số') =>
  expect.poll(() => phone.openKeyboard(field), { timeout: 90_000 }).toBe(kind);

const digitsOf = ({ label, value }: Shown) => (value || label).replace(/\D/g, '');

/** Từ lúc trang đang tải tới lúc vào sổ dùng riêng trên máy, bỏ qua đăng nhập. */
async function enterLocalBook(phone: Phone): Promise<void> {
  const gate = 'Dùng riêng trên máy này';
  // iPhone ảo có lúc hơn một phút mới bắt đầu tải trang, có lúc bỏ sót cú chạm đầu tiên.
  await expect(async () => {
    // Safari mới cài hay bật lên một mẹo nhỏ, che mất nút bên dưới.
    if (await phone.isShowing('Xem dấu trang, menu')) await phone.pressSystem(iosButton('Đóng'));
    if (await phone.isShowing(gate)) await phone.tap(gate);
    await phone.see('Hôm nay', 10);
  }).toPass({ timeout: 240_000 });
}

/** Mở lại ứng dụng từ màn hình chính, vào thẳng sổ dùng riêng trên máy. */
async function openLocalBook(phone: Phone): Promise<void> {
  await phone.restartApp();
  await enterLocalBook(phone);
}

/** Bấm một nút của hộp hỏi. Trang bên dưới có thể có nút trùng tên, nằm cao hơn. */
function answer(phone: Phone, label: string): Promise<Shown> {
  return phone.press(`nút ${label} trong hộp hỏi`, (screen) =>
    screen
      .filter((item) => item.kind === 'button' && item.label === label)
      .sort((a, b) => b.top - a.top)
      .at(0),
  );
}

/** Như `openLocalBook` nhưng sổ phải còn trống: lần chạy trước để sót gì thì dọn đi. */
async function openEmptyBook(phone: Phone): Promise<void> {
  await openLocalBook(phone);
  const isEmpty = () => phone.see('Sổ còn trống', 5);
  if (await isEmpty().catch(() => false)) return;
  await phone.tap('Cài đặt');
  await phone.tap('Tài khoản');
  const button = await phone.until('nút dọn máy', (screen) =>
    ['Đăng xuất', 'Xoá dữ liệu trên máy này'].find((text) => pick(screen, text, 'button')),
  );
  await phone.tap(button, 'button');
  await answer(phone, button === 'Đăng xuất' ? button : 'Xoá hết');
  await openLocalBook(phone);
  await isEmpty();
}

test(
  'MT-01 Mở trang bằng trình duyệt có sẵn của máy',
  given('Điện thoại mới, chưa mở trang lần nào'),
  async ({ phone, step }) => {
    await step(
      'Mở địa chỉ bằng Safari hoặc Chrome → hiện ô Email, Mật khẩu, nút Đăng nhập',
      async () => {
        // Trình duyệt mở lần đầu trên máy ảo có khi mất cả phút, có khi phải mở lại trang.
        await expect(async () => {
          await phone.openInBrowser(APP_URL);
          await phone.see('Đăng nhập', 90);
        }).toPass({ timeout: 360_000 });
        await fieldOf(phone, 'Email');
        await fieldOf(phone, 'Mật khẩu');
      },
    );
  },
);

test(
  'MT-02 Cài ra màn hình chính, làm đúng theo hướng dẫn trong ứng dụng',
  given('Đang mở trang bằng trình duyệt'),
  async ({ phone, step }) => {
    await step('Vào Cài đặt → thấy phần Cài vào điện thoại, đúng loại máy', async () => {
      await phone.openInBrowser(APP_URL);
      await enterLocalBook(phone);
      await phone.tap('Cài đặt');
      await phone.see('Cài vào điện thoại');
      await phone.see(phone.isIPhone ? 'Mở trang này bằng Safari' : 'Cài Sổ Boxing');
    });

    if (phone.isIPhone)
      await step(
        'Bấm ⋯, Chia sẻ, nút cuối cùng, Thêm vào Màn hình chính, Thêm → có biểu tượng Sổ Boxing',
        async () => {
          // Nút ⋯ có tên là "Thêm".
          await phone.pressSystem(iosButton('Thêm'));
          await phone.pressSystem(iosButton('Chia sẻ'));
          // Nút cuối cùng tên là "Xem thêm", iOS 26.2 thì ghi "Thêm".
          await phone.pressSystem(
            iosCell('name == "actionGroupCell" AND label IN {"Xem thêm", "Thêm"}'),
          );
          await phone.pressSystem(iosCell('label == "Thêm vào Màn hình chính"'));
          const asApp = await phone.until('công tắc mở như ứng dụng', (screen) =>
            pick(screen, 'Mở dưới dạng ứng dụng web', 'button'),
          );
          expect(asApp.isOn).toBe(true);
          await phone.pressSystem(`**/XCUIElementTypeNavigationBar/${iosButton('Thêm')}`);
          await phone.findIcon(120);
        },
      );
    else
      await step('Bấm Cài Sổ Boxing, rồi Cài đặt → có biểu tượng Sổ Boxing', async () => {
        await phone.tap('Cài Sổ Boxing');
        const button = await phone.press('hộp cài của Chrome', (screen) =>
          screen.find(({ id }) => id.endsWith('positive_button')),
        );
        expect(button.label).toBe('Cài đặt');
        // Máy ảo không có CH Play nên Android hỏi thêm một lần.
        await phone.press('hộp hỏi của Android', (screen) =>
          pick(screen, 'Thêm vào màn hình chính', 'button'),
        );
        await phone.findIcon(120);
      });
  },
);

test(
  'MT-03 Mở từ màn hình chính thì chạy như một ứng dụng',
  given('Đã cài ra màn hình chính'),
  async ({ phone, step }) => {
    await step('Bấm biểu tượng → mở toàn màn hình, không có thanh địa chỉ', async () => {
      await openLocalBook(phone);
      const bars = (await phone.look()).filter(({ id }) => /url_bar|TabBarItemTitle/.test(id));
      expect(bars).toEqual([]);
    });
    await step(
      'Nhìn mép trên, mép dưới → chữ không bị đồng hồ, thanh vuốt che, thanh thẻ nằm sát đáy',
      async () => {
        const { top, bottom } = await phone.safeArea();
        // Chữ "Hôm nay" có ở cả tiêu đề trên cùng lẫn thanh thẻ dưới cùng.
        const words = (await phone.look()).filter(
          ({ kind, label }) => kind === 'text' && label === 'Hôm nay',
        );
        const lowest = Math.max(...words.map((item) => item.top + item.height));
        expect(words.length).toBeGreaterThan(1);
        expect(Math.min(...words.map((item) => item.top))).toBeGreaterThanOrEqual(top);
        expect(lowest).toBeLessThanOrEqual(bottom);
        // iOS 26 có lỗi bỏ trống ở đáy một dải cao đúng bằng thanh trạng thái.
        expect(bottom - lowest).toBeLessThan(top);
      },
    );
    await step('Mở Cài đặt → không còn phần hướng dẫn cài', async () => {
      await phone.tap('Cài đặt');
      await phone.see('Dữ liệu và sao lưu');
      expect(await phone.isShowing('Cài vào điện thoại')).toBe(false);
    });
  },
);

test(
  'MT-04 HLV đăng nhập trên máy của mình rồi tích đã nhận tiền',
  given('Thầy Thử có tài khoản, tháng này được 360.000 hoa hồng'),
  async ({ phone, step }) => {
    const month = monthOf(toISODate(new Date()));
    await openGym({ members: [member()], revenues: [revenue({ ...mine, month })] });
    await openEmptyBook(phone);

    await step('Bấm ô Email → bàn phím có sẵn phím @', async () => {
      await phone.tap('Cài đặt');
      await phone.tap('Tài khoản');
      await expectKeyboard(phone, 'Email', 'email');
    });
    await step('Gõ email, mật khẩu, bấm Đăng nhập → vào được, đúng tên Thầy Thử', async () => {
      await phone.type('Email', COACH);
      await phone.type('Mật khẩu', PASSWORD);
      await phone.tap('Đăng nhập');
      await phone.see('HLV Thầy Thử');
    });
    await step('Mở Hoa hồng → thấy 360.000 đ', async () => {
      await phone.restartApp();
      await phone.openTab('Hoa hồng');
      await phone.see('360.000');
    });
    await step('Tích Đã nhận tiền, chọn Đã nhận đủ tiền → máy chủ ghi đã nhận', async () => {
      await phone.tap('Đã nhận tiền hoa hồng');
      await phone.see('Chắc chắn đã nhận đủ tiền?');
      await phone.press('nút Đã nhận đủ tiền', (screen) =>
        pick(screen, 'Đã nhận đủ tiền', 'button'),
      );
      await phone.see('Muốn sửa thì nhờ quản trị mở lại.');
      await expect(async () =>
        expect(
          await read(`ledgers/${COACH_ID}/records/payrolls__${month}_${COACH_ID}`),
        ).toMatchObject({ data: { paid: true, paidAmount: 360_000 } }),
      ).toPass({ timeout: 60_000 });
    });
    await step('Đăng xuất → máy sạch, về sổ trống', async () => {
      await phone.restartApp();
      await phone.tap('Cài đặt');
      await phone.tap('Tài khoản');
      await phone.tap('Đăng xuất');
      await phone.see('Đăng xuất khỏi máy này?');
      await answer(phone, 'Đăng xuất');
      await openLocalBook(phone);
      await phone.see('Sổ còn trống');
    });
  },
);

test(
  'MT-05 Thêm học viên, bán vé, tích vé bằng bàn phím của máy',
  given('Sổ dùng riêng trên máy, chưa có ai'),
  async ({ phone, step }) => {
    await openEmptyBook(phone);
    await step('Bấm ô Tên → bàn phím chữ mở ra, màn hình không bị phóng to', async () => {
      await phone.tap('Thêm học viên bằng tay');
      const before = await fieldOf(phone, 'Tên');
      await expectKeyboard(phone, 'Tên', 'chữ');
      const after = await fieldOf(phone, 'Tên');
      expect([after.left, after.width]).toEqual([before.left, before.width]);
    });
    await step('Gõ tên có dấu, gõ số điện thoại bằng bàn phím số → chữ hiện đúng', async () => {
      await phone.type('Tên', 'Anh Mẫu');
      await expectKeyboard(phone, 'Số điện thoại', 'số');
      await phone.type('Số điện thoại', '0900000001');
      expect(await phone.valueOf('Tên')).toBe('Anh Mẫu');
      expect(await phone.valueOf('Số điện thoại')).toBe('0900000001');
    });
    await step('Lưu, chọn Vé tích, gõ giá 1200000 → tự chấm thành 1.200.000', async () => {
      await phone.tap('Lưu và ghi đóng tiền');
      await phone.tap('Vé tích');
      await expectKeyboard(phone, 'Giá gói', 'số');
      await phone.type('Giá gói', '1200000');
      expect(await phone.valueOf('Giá gói')).toBe('1.200.000');
    });
    await step('Ghi đóng tiền → Hôm nay có Anh Mẫu, còn 12 buổi', async () => {
      await phone.tap('Ghi đóng tiền', 'button');
      await phone.until('trang đóng tiền khép lại', (screen) => !pick(screen, 'Giá gói', 'field'));
      await openLocalBook(phone);
      await phone.see('Còn 12 buổi');
    });
    await step('Bấm vào Anh Mẫu → còn 11 buổi', async () => {
      await phone.tap('Anh Mẫu');
      await phone.see('Còn 11 buổi');
    });
  },
);

test(
  'MT-06 Mất mạng, tắt hẳn rồi mở lại vẫn dùng được',
  given('Đã cài, sổ có Anh Mẫu còn 11 buổi'),
  async ({ phone, site, step }) => {
    await site.stop();
    try {
      await step('Mất mạng, tắt hẳn rồi mở lại → vẫn lên, Anh Mẫu còn 11 buổi', async () => {
        await openLocalBook(phone);
        await phone.see('Còn 11 buổi');
      });
      await step('Bỏ tích Anh Mẫu, tắt hẳn rồi mở lại → giữ đúng 12 buổi', async () => {
        await phone.tap('Anh Mẫu');
        await phone.see('Còn 12 buổi');
        await openLocalBook(phone);
        await phone.see('Còn 12 buổi');
      });
    } finally {
      await site.start();
    }
  },
);

test('MT-07 Xuất Excel ra máy', given('Sổ có Anh Mẫu'), async ({ phone, step }) => {
  const file = `so-boxing-${toISODate(new Date())}`;
  await openLocalBook(phone);
  await step(
    'Bấm Xuất ra Excel → iPhone mở bảng Chia sẻ kèm file, Android tải file về máy',
    async () => {
      await phone.tap('Cài đặt');
      await phone.tap('Dữ liệu và sao lưu');
      await phone.tap('Xuất ra Excel');
      if (phone.isIPhone) await phone.see(file);
      else
        await expect
          .poll(() => execFileSync('adb', ['shell', 'ls', '/sdcard/Download']).toString(), {
            timeout: 30_000,
          })
          .toContain(`${file}.xlsx`);
    },
  );
});

test(
  'MT-08 Nhắn tin cho khách từ hồ sơ',
  given('Anh Mẫu có số 0900 000 001'),
  async ({ phone, step }) => {
    if (phone.isIPhone)
      test.info().annotations.push({
        type: 'note',
        description: 'iPhone ảo không hiện số người nhận, thử tiếp ở TT-02',
      });
    // iPhone ảo gặp số nào, liên kết dạng nào cũng chỉ ghi "Đang tìm kiếm" ở ô người nhận.
    const isRecipient = (item: Shown) =>
      phone.isIPhone
        ? item.id === 'To:' && item.value !== ''
        : digitsOf(item).endsWith('900000001') && !item.label.includes('Anh');
    await openLocalBook(phone);
    await step('Mở hồ sơ, bấm Nhắn tin → ứng dụng Tin nhắn mở ra, soạn tin cho khách', async () => {
      await phone.openTab('Học viên');
      await phone.tap('Anh Mẫu');
      await phone.tap('Nhắn tin');
      await expect(async () => {
        // Lần đầu mở Tin nhắn trên iPhone thì có lời giới thiệu che lên trên.
        if (await phone.isShowing('Được chia sẻ với bạn')) await phone.tap('OK', 'button');
        await phone.until('người nhận', (screen) => screen.find(isRecipient), 5);
      }).toPass({ timeout: 90_000 });
    });
  },
);

test(
  'MT-09 Gọi cho khách từ hồ sơ',
  given('Anh Mẫu có số 0900 000 001'),
  async ({ phone, step }) => {
    test.skip(phone.isIPhone, 'iPhone ảo không có ứng dụng Điện thoại, thử ở TT-02');
    await openLocalBook(phone);
    await step('Mở hồ sơ, bấm Gọi → bàn phím gọi mở ra, đã điền sẵn số', async () => {
      await phone.openTab('Học viên');
      await phone.tap('Anh Mẫu');
      await phone.tap('Gọi');
      await phone.until('số của khách', (screen) =>
        screen.find((item) => item.id.includes('dialer') && digitsOf(item) === '0900000001'),
      );
    });
  },
);
