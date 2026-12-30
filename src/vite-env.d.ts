/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** Cấu hình Firebase dạng JSON, tuỳ chọn. Xem mục "Đồng bộ nhiều máy" trong README. */
  readonly VITE_FIREBASE_CONFIG?: string;
}
