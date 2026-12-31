import { defineConfig } from '@vite-pwa/assets-generator/config';

const background = '#a3201d';

/** Tạo lại biểu tượng: npm run icons */
export default defineConfig({
  preset: {
    transparent: { sizes: [192, 512], favicons: [], padding: 0 },
    maskable: { sizes: [512], padding: 0.1, resizeOptions: { background } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background } },
  },
  images: ['public/favicon.svg'],
});
