import { expect, type Page } from '@playwright/test';
import writeExcelFile from 'write-excel-file/node';
import { exercise, lesson, member, pack } from '../builders';
import { given, step } from '../case';
import { openBook, test } from './book';

/** File giáo án giả, cùng bố cục với file phòng tập đang dùng. */
async function importTraining(page: Page) {
  const buffer = await writeExcelFile([
    {
      sheet: 'Bài tập',
      data: [
        ['Tuần-Tháng', 'Nội dung', 'Mô tả'],
        ['T5- tháng 12', 'Sức mạnh', '* Khởi động\nnhảy dây 5p\n\n* Vòng tạ mẫu\n1. ôn Tech 1'],
        [null, 'Tốc độ', '* Bao tốc độ mẫu'],
      ],
    },
    {
      sheet: 'Technique',
      data: [
        ['Số', 'Technical'],
        [1, '1 + 2 + né'],
      ],
    },
    {
      sheet: 'Tập cặp 2',
      data: [
        ['Loại bài tập', 'Bài tập', 'Phương pháp tập', 'Độ khó'],
        ['Phản xạ', 'Chạm rồi né mẫu', 'A: jab\nB: né', 'Dễ'],
        [null, 'Đánh rồi thoát mẫu', 'A đánh, B thoát góc', 'Khó'],
      ],
    },
  ]).toBuffer();
  await page.goto('/#/settings/import');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'giao-an.xlsx', mimeType: 'application/octet-stream', buffer });
}

test(
  'GA-01 Nhập giáo án từ Excel, xem bài và tra số Tech',
  given('Sổ trống. File có 2 bài của tuần 5 tháng 12 và 3 bài tập'),
  async ({ page }) => {
    await step('Chọn file → báo đọc được 2 bài, 1 tuần', async () => {
      await importTraining(page);
      await expect(page.getByText('2 bài, 1 tuần')).toBeVisible();
    });
    await step('Bấm Nhập vào sổ → giáo án nằm ở mục Tuần này', async () => {
      await page.getByRole('button', { name: 'Nhập vào sổ' }).click();
      await expect(page.getByRole('heading', { name: 'Tuần này' })).toBeVisible();
    });
    await step('Mở bài Sức mạnh, bấm Xem các bài Tech → hiện nội dung Tech 1', async () => {
      await page.getByRole('link', { name: /Sức mạnh.*Vòng tạ mẫu/ }).click();
      await page.getByText('Xem các bài Tech').click();
      await expect(page.getByText('1 + 2 + né')).toBeVisible();
    });
    await step('Bấm Dùng lại cho tuần khác, chọn Tuần 2 → có bài ở tuần 2 tháng 1', async () => {
      await page.getByRole('link', { name: 'Dùng lại cho tuần khác' }).click();
      await expect(page.getByText('Tuần 1 tháng 1/2027')).toBeVisible();
      await page.getByRole('button', { name: 'Tuần 2', exact: true }).click();
      await page.getByRole('button', { name: 'Lưu giáo án' }).click();
      await expect(page.getByText('Đã lưu giáo án.')).toBeVisible();
      await page.goto('/#/training');
      await expect(page.getByRole('heading', { name: 'Tuần 2 tháng 1/2027' })).toBeVisible();
    });
  },
);

test(
  'GA-02 Soạn bài còn thiếu của hôm nay, chèn bài từ thư viện',
  given('Hôm nay là buổi Kỹ thuật, chưa soạn. Thư viện có bài Đánh rồi thoát mẫu'),
  async ({ page }) => {
    await openBook(page, {
      members: [member()],
      packages: [pack()],
      lessons: [lesson()],
      exercises: [
        exercise({ title: 'Đánh rồi thoát mẫu', description: 'A đánh, B thoát góc' }),
        exercise({ id: 'x2', title: 'Chạm rồi né mẫu', order: 1 }),
      ],
    });
    await step('Ở Hôm nay, bấm Chưa soạn → mở đúng tuần 5 tháng 12', async () => {
      await page.goto('/#/');
      await page.getByRole('link', { name: /Kỹ thuật.*Chưa soạn/ }).click();
      await expect(page.getByText('Tuần 5 tháng 12/2026')).toBeVisible();
    });
    await step('Chèn bài từ thư viện, tìm "thoat" → nội dung bài được điền vào', async () => {
      await page.getByRole('button', { name: 'Chèn bài từ thư viện' }).click();
      await page.getByLabel('Tìm bài tập').fill('thoat');
      await page.getByRole('button', { name: /Đánh rồi thoát mẫu/ }).click();
      await expect(page.getByLabel('Giáo án', { exact: true })).toHaveValue(
        '- Đánh rồi thoát mẫu: A đánh, B thoát góc',
      );
    });
    await step('Bấm Lưu giáo án → Hôm nay hiện bài vừa soạn', async () => {
      await page.getByRole('button', { name: 'Lưu giáo án' }).click();
      await expect(page.getByRole('link', { name: /Kỹ thuật.*Đánh rồi thoát mẫu/ })).toBeVisible();
    });
  },
);

test(
  'GA-03 Lọc, sửa và xoá bài trong thư viện',
  given('Mục Tập cặp 2 có một bài dễ và một bài khó'),
  async ({ page }) => {
    await importTraining(page);
    await page.getByRole('button', { name: 'Nhập vào sổ' }).click();
    const rows = page.getByRole('main').getByRole('listitem');
    await step('Vào Thư viện bài tập, chọn Tập cặp 2, chọn Khó → còn 1 bài', async () => {
      await page.getByRole('link', { name: 'Thư viện bài tập' }).click();
      await page.getByRole('button', { name: 'Tập cặp 2' }).click();
      await page.getByRole('button', { name: 'Khó' }).click();
      await expect(rows).toHaveCount(1);
    });
    await step('Đổi tên bài rồi lưu → tên mới hiện ngay', async () => {
      await page.getByRole('link', { name: /Đánh rồi thoát mẫu/ }).click();
      await page.getByRole('link', { name: 'Sửa bài tập' }).click();
      await page.getByLabel('Tên bài').fill('Bài đã đổi tên');
      await page.getByRole('button', { name: 'Lưu bài tập' }).click();
      await expect(page.getByRole('heading', { name: 'Bài đã đổi tên' })).toBeVisible();
    });
    await step('Xoá bài → hỏi lại, xoá xong chỉ còn bài kia', async () => {
      await page.getByRole('link', { name: 'Sửa bài tập' }).click();
      await page.getByRole('button', { name: 'Xoá bài tập' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Xoá bài tập' }).click();
      await expect(page.getByText('Đã xoá bài tập.')).toBeVisible();
      await expect(rows).toHaveCount(1);
      await expect(page.getByRole('link', { name: /Chạm rồi né mẫu/ })).toBeVisible();
    });
  },
);
