import { expect, type Page } from '@playwright/test';
import { appendFile, cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';
import { lessonId } from '../../src/domain/training';
import { exercise, lesson, member, pack, revenue } from '../builders';
import { given, step } from '../case';
import { addMember, rowOf } from '../screen';
import { openBook, test } from './book';

const LONG_NAME = 'Học viên có cái tên rất dài để thử xuống dòng';

const lessons = [5, 4].flatMap((week) =>
  ['Sức mạnh', 'Kỹ thuật', 'Tốc độ'].map((focus, order) =>
    lesson({ id: lessonId({ month: '2026-12', week }, focus), week, focus, order }),
  ),
);

/** Một sổ có đủ mọi loại dữ liệu, để màn hình nào cũng có gì đó mà hiện. */
const openFullBook = (page: Page) =>
  openBook(page, {
    members: [member({ name: LONG_NAME, phone: '0900000001', schedule: { 2: '17:30' } })],
    packages: [pack()],
    revenues: [revenue({ payer: LONG_NAME })],
    lessons,
    exercises: [exercise()],
  });

const SCREENS = [
  '#/',
  '#/members',
  '#/members/new',
  '#/members/extend',
  '#/members/m1',
  '#/members/m1/edit',
  '#/members/m1/packages/new',
  '#/members/m1/packages/p1',
  '#/training',
  '#/training/new',
  '#/training/lessons/2026-12_5_sucmanh',
  '#/training/library/pair',
  '#/training/exercises/x1',
  '#/training/exercises/new/strength',
  '#/schedule',
  '#/income',
  '#/income/revenue/r1',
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
];

async function openScreen(page: Page, screen: string) {
  await page.goto(`/${screen}`);
  await expect(page.getByRole('main')).toBeVisible();
  // Vào nhầm địa chỉ thì ứng dụng tự chuyển về trang khác.
  expect(new URL(page.url()).hash || '#/').toBe(screen);
}

test(
  'CD-01 Hướng dẫn cài vào điện thoại đúng loại máy',
  given('Mở bằng trình duyệt, chưa cài'),
  async ({ page }, { project }) => {
    const guide = page.locator('.notice');
    await step(
      'Mở Cài đặt → iPhone chỉ nút Chia sẻ của Safari, Android chỉ nút ⋮ của Chrome',
      async () => {
        await page.goto('/#/settings');
        await expect(guide).toContainText('Cài vào điện thoại');
        await expect(guide).toContainText(
          project.name === 'iPhone' ? 'bấm nút Chia sẻ' : 'bấm nút ⋮',
        );
        await expect(guide).toContainText('Thêm vào Màn hình chính');
      },
    );
    if (project.name === 'Android')
      await step('Android cho cài thẳng → có nút Cài Sổ Boxing, bấm là cài', async () => {
        await page.evaluate(() => {
          const event = new Event('beforeinstallprompt', { cancelable: true });
          const prompt = async () => void Object.assign(window, { isAsked: true });
          window.dispatchEvent(Object.assign(event, { prompt }));
        });
        await page.getByRole('button', { name: 'Cài Sổ Boxing' }).click();
        expect(await page.evaluate(() => 'isAsked' in window)).toBe(true);
      });
    await step('Mở từ màn hình chính sau khi cài → phần hướng dẫn tự ẩn', async () => {
      await page.addInitScript(() =>
        Object.defineProperty(navigator, 'standalone', { value: true }),
      );
      await page.reload();
      await expect(page.getByRole('link', { name: /Tài khoản/ })).toBeVisible();
      await expect(guide).toBeHidden();
    });
  },
);

test(
  'CD-02 Mất mạng vẫn mở được và ghi được',
  given('Đã mở ứng dụng ít nhất một lần khi có mạng'),
  async ({ page, context }) => {
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await step('Ngắt mạng, đóng rồi mở lại → ứng dụng vẫn lên', async () => {
      await context.setOffline(true);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Hôm nay' })).toBeVisible();
    });
    await step('Thêm Em Ngoại Tuyến, mở lại lần nữa → vẫn còn Em Ngoại Tuyến', async () => {
      await addMember(page, 'Em Ngoại Tuyến');
      await page.goto('/#/members');
      await page.reload();
      await expect(rowOf(page, 'Em Ngoại Tuyến')).toBeVisible();
    });
  },
);

test(
  'CD-03 Có bản mới thì hỏi, bấm Cập nhật là lên bản mới',
  given('Đang mở bản cũ, máy chủ vừa có bản mới'),
  async ({ page }) => {
    // Bản sao riêng, vì các case khác cũng đang mở ứng dụng từ thư mục dist.
    const dist = await mkdtemp(join(tmpdir(), 'so-boxing-'));
    await cp('dist', dist, { recursive: true });
    const server = await preview({
      ...{ configFile: false, root: dist, build: { outDir: '.' }, logLevel: 'error' },
      preview: { port: 4175 },
    });
    try {
      await page.goto(server.resolvedUrls?.local[0] ?? '');
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
      await step('Máy chủ có bản mới → hiện dòng Có phiên bản mới, chưa tự đổi gì', async () => {
        await appendFile(join(dist, 'sw.js'), '\n// bản mới');
        await page.evaluate(async () => {
          await (await navigator.serviceWorker.getRegistration())?.update();
        });
        await expect(page.getByText('Có phiên bản mới của Sổ Boxing.')).toBeVisible();
      });
      await step('Bấm Cập nhật → ứng dụng tự mở lại bằng bản mới', async () => {
        await page.evaluate(() => Object.assign(window, { isOldPage: true }));
        await page.getByRole('button', { name: 'Cập nhật' }).click();
        await page.waitForFunction(() => !('isOldPage' in window));
        await expect(page.getByRole('heading', { name: 'Hôm nay' })).toBeVisible();
        await expect(page.getByText('Có phiên bản mới')).toBeHidden();
      });
    } finally {
      await server.close();
      await rm(dist, { recursive: true });
    }
  },
);

test(
  'GD-01 Không màn hình nào phải kéo ngang, kể cả máy nhỏ nhất',
  given('Màn hình rộng 320 điểm, tên học viên rất dài'),
  async ({ page }) => {
    await openFullBook(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await step(
      `Mở lần lượt ${SCREENS.length} màn hình → không màn hình nào tràn ngang`,
      async () => {
        for (const screen of SCREENS) {
          await openScreen(page, screen);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect.soft(overflow, `tràn ngang ở ${screen}`).toBeLessThanOrEqual(0);
        }
      },
    );
  },
);

test(
  'GD-02 Chữ trong ô nhập và nút bấm đủ to cho ngón tay',
  given('Sổ có đủ học viên, giáo án, khoản thu'),
  async ({ page }) => {
    await openFullBook(page);
    const small = { text: [] as string[], button: [] as string[] };
    await step(`Mở lần lượt ${SCREENS.length} màn hình, đo mọi ô nhập và nút`, async () => {
      for (const screen of SCREENS) {
        await openScreen(page, screen);
        const found = await page.evaluate(() => {
          const visible = <T extends Element>(selector: string) =>
            [...document.querySelectorAll<T & HTMLElement>(selector)].filter((item) =>
              item.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
            );
          const nameOf = (item: HTMLElement) =>
            item.getAttribute('aria-label') ?? (item.innerText || item.id || item.tagName);
          const height = (item: Element) => item.getBoundingClientRect().height;
          return {
            text: visible('input:not([type=checkbox], [type=file]), select, textarea')
              .filter((item) => parseFloat(getComputedStyle(item).fontSize) < 16)
              .map(nameOf),
            button: visible<HTMLInputElement>('button, a, select, input, textarea, summary')
              // Bấm vào nhãn cũng là bấm vào ô, nên lấy phần cao hơn.
              .filter(
                (item) => Math.max(height(item), ...[...(item.labels ?? [])].map(height)) < 44,
              )
              .map((item) => `${nameOf(item)} (cao ${Math.round(height(item))})`),
          };
        });
        small.text.push(...found.text.map((item) => `${screen}: ${item}`));
        small.button.push(...found.button.map((item) => `${screen}: ${item}`));
      }
    });
    await step('Xem ô nhập → chữ từ 16 điểm, iPhone không tự phóng to khi gõ', () =>
      expect(small.text).toEqual([]),
    );
    await step('Xem nút và liên kết → cao từ 44 điểm', () => expect(small.button).toEqual([]));
  },
);

test(
  'GD-03 Mở một dòng rồi quay lại thì vẫn ở đúng chỗ đang xem',
  given('Giáo án dài hơn một màn hình'),
  async ({ page }) => {
    await openFullBook(page);
    await page.setViewportSize({ width: 412, height: 400 });
    const scrollY = () => page.evaluate(() => window.scrollY);
    await step('Cuộn danh sách giáo án xuống, mở bài Tốc độ → trang bài hiện từ đầu', async () => {
      await page.goto('/#/training');
      await expect(page.getByRole('heading', { name: 'Tuần này' })).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 120));
      // Không dùng click(): Playwright sẽ tự cuộn tới liên kết trước khi bấm.
      await page
        .getByRole('link', { name: /Tốc độ/ })
        .first()
        .dispatchEvent('click');
      await expect(page.getByRole('heading', { name: 'Tốc độ', exact: true })).toBeVisible();
      expect(await scrollY()).toBe(0);
    });
    await step('Bấm Quay lại → danh sách vẫn ở chỗ vừa cuộn tới', async () => {
      await page.getByRole('button', { name: 'Quay lại' }).click();
      await expect(page.getByRole('heading', { name: 'Tuần này' })).toBeVisible();
      await expect.poll(scrollY).toBe(120);
    });
  },
);

test(
  'GD-04 Gọi, nhắn Zalo, nhắn tin cho khách sắp hết hạn',
  given('Em Thử, số 0900 000 001, gói hết hạn ngày 01/01'),
  async ({ page, context }) => {
    await context.route('https://zalo.me/**', (route) => route.fulfill({ body: 'Zalo' }));
    await openBook(page, { members: [member({ phone: '0900000001' })], packages: [pack()] });
    await page.goto('/#/members/m1');
    const message =
      'Chào Em Thử, gói tập boxing của mình sẽ hết hạn ngày 01/01. Mình gia hạn để giữ lịch tập nhé!';
    await step('Bấm Gọi → điện thoại mở phần gọi với đúng số', async () => {
      await expect(page.getByRole('link', { name: 'Gọi' })).toHaveAttribute(
        'href',
        'tel:0900000001',
      );
    });
    await step('Bấm Nhắn tin → tin đã soạn sẵn lời nhắc', async () => {
      const link = await page.getByRole('link', { name: 'Nhắn tin' }).getAttribute('href');
      expect(decodeURIComponent(link ?? '')).toBe(`sms:0900000001?&body=${message}`);
    });
    await step('Bấm Zalo → mở đúng số, lời nhắc đã chép sẵn để dán', async () => {
      const zalo = page.waitForEvent('popup');
      await page.getByRole('link', { name: 'Zalo' }).click();
      expect((await zalo).url()).toBe('https://zalo.me/0900000001');
      await expect(page.getByText('Đã chép lời nhắc.')).toBeVisible();
    });
  },
);
