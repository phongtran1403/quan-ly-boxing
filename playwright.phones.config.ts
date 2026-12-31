import { defineConfig } from '@playwright/test';
import { IOS } from './tests/phones/phone.ts';

const { CI, PHONE = 'Android' } = process.env;

/**
 * Điện thoại ảo chạy iOS và Android thật, điều khiển qua Appium. Chạy bằng
 * `PHONE=iPhone npm run test:phones` (cần máy Mac) hoặc `PHONE=Android npm run test:phones`.
 */
export default defineConfig({
  testDir: 'tests/phones',
  forbidOnly: !!CI,
  workers: 1,
  timeout: 12 * 60_000,
  // Máy ảo của GitHub có lúc rất chậm. Case nào phải chạy lại thì bảng test case ghi rõ.
  retries: CI ? 1 : 0,
  reporter: [[CI ? 'github' : 'list'], ['json', { outputFile: 'ket-qua/phones.json' }]],
  projects: [
    {
      name: PHONE,
      metadata: {
        runsOn: PHONE === 'iPhone' ? `iPhone 17 ảo, iOS ${IOS}` : 'Pixel 7 ảo, Android 16',
      },
    },
  ],
  webServer: {
    // Mở iPhone ảo lần đầu có khi quá mười phút, lâu hơn hạn chờ mặc định của Appium.
    command: 'appium --log ket-qua/appium.log --log-level info --keep-alive-timeout 0',
    url: 'http://127.0.0.1:4723/status',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
