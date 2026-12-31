import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

const PORT = 4174;

/** Quản trị và HLV trên nhiều máy, nối tới Firebase giả lập. Chạy bằng `npm run test:sync`. */
export default defineConfig({
  ...base,
  testDir: 'tests/emulator',
  testMatch: '*.spec.ts',
  reporter: [[process.env.CI ? 'github' : 'list'], ['json', { outputFile: 'ket-qua/sync.json' }]],
  // Các bài dùng chung một máy chủ giả lập.
  workers: 1,
  // Mỗi bài đăng nhập hai máy, và phải đợi số liệu đi từ máy này sang máy kia.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npm run build:emulator && npx vite preview --outDir dist-emulator --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
  },
});
