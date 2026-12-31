import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { appsScript } from './apps-script/plugin.ts';
import pkg from './package.json' with { type: 'json' };

// GitHub Pages phục vụ ứng dụng ở /<tên-repo>/ nên workflow truyền BASE_PATH vào.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    appsScript(),
    VitePWA({
      // "prompt": có bản mới thì hỏi, không tự tải lại trang khi đang nhập liệu.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: base,
        name: 'Sổ Boxing - Quản lý học viên',
        short_name: 'Sổ Boxing',
        description: 'Quản lý học viên, gói tập, điểm danh, lịch ca và hoa hồng cho lớp boxing.',
        lang: 'vi',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1d1613',
        theme_color: '#1d1613',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'happy-dom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    reporters: ['default', ['json', { outputFile: 'ket-qua/unit.json' }]],
  },
});
