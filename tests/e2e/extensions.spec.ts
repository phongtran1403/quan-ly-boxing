import { expect, type Page } from '@playwright/test';
import { member, pack } from '../builders';
import { given, step } from '../case';
import { rowOf } from '../screen';
import { openBook, test } from './book';

const choice = (page: Page, name: RegExp) => page.getByRole('checkbox', { name });
const submit = (page: Page) => page.getByRole('main').locator('button[type=submit]');

/** Một người còn hạn, một người sắp hết, một người quá hạn, một vé không hạn, một người đã nghỉ. */
async function openExtend(page: Page) {
  const people = [
    { id: 'm1', name: 'Anh Còn Hạn', endOn: '2027-01-10' },
    { id: 'm2', name: 'Chị Sắp Hết', endOn: '2026-12-31' },
    { id: 'm3', name: 'Em Quá Hạn', endOn: '2026-12-20' },
    { id: 'm4', name: 'Chú Vé Không Hạn', endOn: null, totalSessions: 12 },
    { id: 'm5', name: 'Cô Đã Nghỉ', endOn: '2027-01-10', archived: true },
  ];
  await openBook(page, {
    members: people.map(({ id, name, archived = false }) => member({ id, name, archived })),
    packages: people.map(({ id, endOn, totalSessions = null }) =>
      pack({ id: `p-${id}`, memberId: id, endOn, totalSessions }),
    ),
  });
  await page.goto('/#/members');
  await page.getByRole('link', { name: 'Cộng ngày hàng loạt' }).click();
}

const SCENE = 'Có người còn hạn, sắp hết, quá hạn, vé không hạn và người đã nghỉ';

test('CN-01 Nghỉ lễ 4 ngày: chỉ người được chọn được cộng', given(SCENE), async ({ page }) => {
  await step('Bấm Cộng ngày hàng loạt → người còn hạn được chọn sẵn', async () => {
    await openExtend(page);
    await expect(choice(page, /Anh Còn Hạn/)).toBeChecked();
    await expect(choice(page, /Chị Sắp Hết/)).toBeChecked();
    await expect(choice(page, /Em Quá Hạn/)).not.toBeChecked();
  });
  await step('Bỏ chọn Chị Sắp Hết, ghi 4 ngày → hiện ngày kết thúc cũ và mới', async () => {
    await choice(page, /Chị Sắp Hết/).click();
    await page.getByLabel('Số ngày cộng').fill('4');
    await page.getByLabel('Lý do').fill('Nghỉ Tết');
    await expect(choice(page, /Anh Còn Hạn/)).toContainText('10/01/2027 → 14/01/2027');
    await expect(choice(page, /Chị Sắp Hết/)).not.toContainText('→');
  });
  await step('Bấm Cộng 4 ngày cho 1 người → báo đã cộng', async () => {
    await page.getByRole('button', { name: 'Cộng 4 ngày cho 1 người' }).click();
    await expect(page.getByText('Đã cộng 4 ngày cho 1 người.')).toBeVisible();
    await expect(page.getByText('+4 ngày, Nghỉ Tết')).toBeVisible();
  });
  await step('Mở Học viên → chỉ Anh Còn Hạn được thêm 4 ngày', async () => {
    await page.goto('/#/members');
    await expect(rowOf(page, 'Anh Còn Hạn')).toContainText('Còn 15 ngày');
    await expect(rowOf(page, 'Chị Sắp Hết')).toContainText('Còn 1 ngày');
    await expect(rowOf(page, 'Em Quá Hạn')).toContainText('Quá hạn 10 ngày');
  });
});

test('CN-02 Chọn hết, bỏ chọn hết, chọn thêm người quá hạn', given(SCENE), async ({ page }) => {
  await openExtend(page);
  await step('Bấm Chọn hết → chọn cả 3 người có ngày kết thúc', async () => {
    await page.getByRole('button', { name: 'Chọn hết', exact: true }).click();
    await expect(submit(page)).toHaveText('Cộng ngày cho 3 người');
  });
  await step('Bấm Bỏ chọn hết → không còn ai, nút Cộng ngày mờ đi', async () => {
    await page.getByRole('button', { name: 'Bỏ chọn hết' }).click();
    await expect(submit(page)).toHaveText('Cộng ngày cho 0 người');
    await expect(submit(page)).toBeDisabled();
  });
  await step('Bấm vào Em Quá Hạn → chọn được riêng người này', async () => {
    await choice(page, /Em Quá Hạn/).click();
    await expect(submit(page)).toHaveText('Cộng ngày cho 1 người');
  });
});

test('CN-03 Quên ghi số ngày thì nhắc, không cộng gì', given(SCENE), async ({ page }) => {
  await openExtend(page);
  await step('Để trống số ngày, bấm Cộng ngày → nhắc ghi số ngày', async () => {
    await submit(page).click();
    await expect(page.getByText('Hãy ghi số ngày cần cộng.')).toBeVisible();
    await expect(page.getByText('Các lần đã cộng')).toBeHidden();
  });
});

test('CN-04 Cộng nhầm thì bỏ được cả lượt', given(SCENE), async ({ page }) => {
  await openExtend(page);
  await step('Cộng 4 ngày cho 2 người → báo đã cộng', async () => {
    await page.getByLabel('Số ngày cộng').fill('4');
    await submit(page).click();
    await expect(page.getByText('Đã cộng 4 ngày cho 2 người.')).toBeVisible();
  });
  await step('Bấm Bỏ ở mục Các lần đã cộng → có hộp hỏi lại', async () => {
    await page.getByRole('button', { name: 'Bỏ', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('2 người sẽ lùi lại 4 ngày');
  });
  await step('Bấm Bỏ lần cộng này → ngày kết thúc trở về như cũ', async () => {
    await page.getByRole('button', { name: 'Bỏ lần cộng này' }).click();
    await expect(page.getByText('Đã bỏ lần cộng ngày.')).toBeVisible();
    await page.goto('/#/members');
    await expect(rowOf(page, 'Anh Còn Hạn')).toContainText('Còn 11 ngày');
    await expect(rowOf(page, 'Chị Sắp Hết')).toContainText('Còn 1 ngày');
  });
});

test('CN-05 Vé không hạn và người đã nghỉ không bị cộng', given(SCENE), async ({ page }) => {
  await openExtend(page);
  await step('Xem danh sách chọn → không có hai người này', async () => {
    await expect(choice(page, /Chú Vé Không Hạn/)).toBeHidden();
    await expect(page.getByText('Cô Đã Nghỉ')).toBeHidden();
  });
  await step('Xem dòng ghi chú → ghi rõ Chú Vé Không Hạn không cần cộng', () =>
    expect(
      page.getByText('Không có ngày kết thúc nên không cần cộng: Chú Vé Không Hạn.'),
    ).toBeVisible(),
  );
});
