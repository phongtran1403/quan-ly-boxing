import { defineConfig, devices } from '@playwright/test';

/** Chạy riêng một loại điện thoại: `PHONE=Android npm run test:e2e`. */
const { CI, PHONE } = process.env;

/** Chạy trên bản build thật (có service worker), với cả hai loại điện thoại. */
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!CI,
  retries: CI ? 1 : 0,
  reporter: [[CI ? 'github' : 'list'], ['json', { outputFile: 'ket-qua/e2e.json' }]],
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
  },
  projects: [
    // Chrome cài sẵn trên máy.
    {
      name: 'Android',
      use: { ...devices['Pixel 7'], channel: 'chrome' },
      metadata: { runsOn: 'Chrome trên khung máy Pixel 7' },
    },
    // WebKit, bộ máy của Safari: `npx playwright install webkit`.
    {
      name: 'iPhone',
      use: devices['iPhone 17'],
      metadata: { runsOn: 'Safari (WebKit) trên khung máy iPhone 17' },
    },
  ].filter(({ name }) => !PHONE || name === PHONE),
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
});
