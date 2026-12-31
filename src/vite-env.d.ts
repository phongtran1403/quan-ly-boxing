/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

declare const __APP_VERSION__: string;

/** Mã Google Apps Script đã đóng gói, xem apps-script/plugin.ts. */
declare module 'virtual:apps-script' {
  const code: string;
  export default code;
}

interface ImportMetaEnv {
  /** Cấu hình Firebase dạng JSON, tuỳ chọn. Xem mục "Đồng bộ nhiều máy" trong README. */
  readonly VITE_FIREBASE_CONFIG?: string;
  /** Có giá trị = nối tới Firebase giả lập trên máy, chỉ dùng khi kiểm thử. */
  readonly VITE_FIREBASE_EMULATOR?: string;
}
