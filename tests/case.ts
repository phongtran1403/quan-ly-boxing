import { test, type TestDetails } from '@playwright/test';

/** 17:00 thứ tư, 30/12/2026: "hôm nay" của mọi case. Tên, số điện thoại, email đều là giả. */
export const NOW = new Date('2026-12-30T17:00:00+07:00');

/**
 * Bộ test case nằm ngay trong mã kiểm thử: tên bài là mã và tên case, `given` là điều kiện có
 * trước, mỗi `step` là một bước dạng "làm gì → thấy gì". `npm run test:report` đọc kết quả chạy
 * rồi dựng thành bảng, nên bảng luôn khớp với những gì đã thật sự được thử.
 */
export const given = (description: string): TestDetails => ({
  annotation: { type: 'given', description },
});

export const { step } = test;
