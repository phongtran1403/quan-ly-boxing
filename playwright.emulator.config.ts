import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

const PORT = 4174;
const OUT_DIR = 'dist-emulator';

/** Quản trị và HLV trên nhiều máy, nối tới Firebase giả lập. Chạy bằng `npm run test:sync`. */
export default defineConfig({
  ...base,
  testDir: 'tests/emulator',
  testMatch: '*.spec.ts',
  // Các bài dùng chung một máy chủ giả lập.
  workers: 1,
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite build --outDir ${OUT_DIR} && npx vite preview --outDir ${OUT_DIR} --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env: {
      VITE_FIREBASE_EMULATOR: '1',
      VITE_FIREBASE_CONFIG: JSON.stringify({ apiKey: 'demo', projectId: 'demo-boxing' }),
    },
    timeout: 120_000,
  },
});
