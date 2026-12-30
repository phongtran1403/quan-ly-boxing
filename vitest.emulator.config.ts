import { defineConfig } from 'vitest/config';

/** Kiểm thử đồng bộ với Firebase giả lập. Chạy bằng `npm run test:sync` (cần Java 21). */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/emulator/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
