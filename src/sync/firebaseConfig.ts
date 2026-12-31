import { z } from 'zod';

const configSchema = z.object({
  apiKey: z.string().min(1),
  projectId: z.string().min(1),
  authDomain: z.string().optional(),
  appId: z.string().optional(),
});
export type FirebaseConfig = z.infer<typeof configSchema>;

const STORAGE_KEY = 'so-boxing.firebase';

/**
 * Đọc đoạn cấu hình dán từ trang Firebase (mã JavaScript `const firebaseConfig = {…}`)
 * hoặc JSON do nút "Sao chép mã kết nối" tạo ra. Chỉ lấy giá trị, không chạy mã.
 */
export function parseFirebaseConfig(text: string): FirebaseConfig | null {
  const values: Record<string, string> = {};
  for (const key of Object.keys(configSchema.shape)) {
    const match = new RegExp(`["']?\\b${key}["']?\\s*:\\s*["'\`]([^"'\`]+)["'\`]`).exec(text);
    if (match?.[1]) values[key] = match[1].trim();
  }
  const parsed = configSchema.safeParse(values);
  return parsed.success ? parsed.data : null;
}

/** Cấu hình dán trong ứng dụng được ưu tiên hơn cấu hình gắn sẵn lúc build. */
export function loadFirebaseConfig(): FirebaseConfig | null {
  const stored = localStorage.getItem(STORAGE_KEY);
  return parseFirebaseConfig(stored ?? import.meta.env.VITE_FIREBASE_CONFIG ?? '');
}

/** Mã kết nối gắn sẵn trong bản đang chạy, nên mọi máy chỉ cần đăng nhập. */
export function hasBuiltInConfig(): boolean {
  return parseFirebaseConfig(import.meta.env.VITE_FIREBASE_CONFIG ?? '') !== null;
}

export function storeFirebaseConfig(config: FirebaseConfig | null): void {
  if (config) localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  else localStorage.removeItem(STORAGE_KEY);
}
