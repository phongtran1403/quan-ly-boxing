import 'fake-indexeddb/auto';

declare module 'vitest' {
  interface TaskMeta {
    /** Điều kiện có trước của một case; mỗi `it` bên trong là một bước "làm gì → thấy gì". */
    given?: string;
  }
}
