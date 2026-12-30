import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';

const WORKER = 'dist/sw.js';

test('bấm Cập nhật thì chuyển sang bản mới, kể cả ngay trong lần mở đầu tiên', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));

  const original = await readFile(WORKER, 'utf8');
  try {
    // Nội dung service worker đổi = máy chủ có bản mới.
    await writeFile(WORKER, `${original}\n// bản mới`);
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())?.update();
    });
    await expect(page.getByText('Có phiên bản mới')).toBeVisible();

    await page.evaluate(() => Object.assign(window, { beforeUpdate: true }));
    await page.getByRole('button', { name: 'Cập nhật' }).click();
    await page.waitForFunction(() => !('beforeUpdate' in window));
    await expect(page.getByRole('heading', { name: 'Hôm nay' })).toBeVisible();
    await expect(page.getByText('Có phiên bản mới')).toBeHidden();
  } finally {
    await writeFile(WORKER, original);
  }
});
