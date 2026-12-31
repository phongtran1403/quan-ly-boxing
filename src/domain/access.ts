import { z } from 'zod';
import type { Adjustment } from './schema';

/** Việc một tài khoản HLV được phép làm. Máy chủ kiểm tra lại từng quyền trong firestore.rules. */
export const PERMISSIONS = {
  attendance: { label: 'Điểm danh, tích vé', hint: 'Đánh dấu ai có mặt.' },
  extend: { label: 'Cộng ngày hàng loạt', hint: 'Dời ngày kết thúc khi nghỉ lễ.' },
  lessons: { label: 'Soạn giáo án, bài tập', hint: 'Thêm, sửa và xoá.' },
  members: { label: 'Thêm, sửa học viên', hint: 'Hồ sơ, số điện thoại, lịch tập.' },
  packages: {
    label: 'Ghi đóng tiền, gia hạn',
    hint: 'Hoa hồng tính cho chính HLV này, theo tỉ lệ ở trên.',
  },
} as const satisfies Record<string, { label: string; hint: string }>;

export type Permission = keyof typeof PERMISSIONS;

const permissionsSchema = z.object({
  attendance: z.boolean().default(false),
  extend: z.boolean().default(false),
  lessons: z.boolean().default(false),
  members: z.boolean().default(false),
  packages: z.boolean().default(false),
} satisfies Record<Permission, z.ZodType>);
export type Permissions = z.infer<typeof permissionsSchema>;

/** Quyền bật sẵn khi tạo tài khoản HLV mới. */
export const DEFAULT_PERMISSIONS: Permissions = {
  attendance: true,
  extend: true,
  lessons: true,
  members: false,
  packages: false,
};

/** Tài khoản đăng nhập của một HLV, do quản trị tạo. */
export const accountSchema = z.object({
  email: z.string(),
  coachId: z.string(),
  /** Tắt là khoá đăng nhập, dữ liệu vẫn còn. */
  active: z.boolean(),
  /** Thấy và sửa được mọi thứ như chủ phòng tập. */
  admin: z.boolean(),
  /** Tỉ lệ hoa hồng khi HLV tự ghi đóng tiền. */
  rate: z.number().min(0).max(1),
  permissions: permissionsSchema,
});
export type Account = z.infer<typeof accountSchema> & { uid: string };

/** Quyền của người đang dùng máy này. */
export interface Access {
  isAdmin: boolean;
  /** HLV gắn với tài khoản. null = chủ phòng tập. */
  coachId: string | null;
  permissions: Permissions;
  rate: number;
}

/** Chủ phòng tập, hoặc người dùng ứng dụng một mình không cần tài khoản. */
export const OWNER_ACCESS: Access = {
  isAdmin: true,
  coachId: null,
  permissions: { attendance: true, extend: true, lessons: true, members: true, packages: true },
  rate: 0,
};

export function accessOf({ admin, coachId, permissions, rate }: Omit<Account, 'uid'>): Access {
  return { isAdmin: admin, coachId, permissions, rate };
}

export function can(access: Access, permission: Permission): boolean {
  return access.isAdmin || access.permissions[permission];
}

/** HLV nào đang có tài khoản đăng nhập được. */
export type HasAccount = (coachId: string) => boolean;

/** Được trả lời thay cho HLV này: chính HLV đó, hoặc quản trị khi HLV chưa có tài khoản. */
export function speaksFor(access: Access, coachId: string, hasAccount: HasAccount): boolean {
  return access.coachId === coachId || (access.isAdmin && !hasAccount(coachId));
}

/**
 * Ai được duyệt: khoản chi do quản trị duyệt, khoản trừ do HLV duyệt, khoản cộng thêm
 * thì quản trị ghi là tính luôn.
 */
export function canDecide(
  access: Access,
  item: Pick<Adjustment, 'kind' | 'coachId'>,
  hasAccount: HasAccount,
): boolean {
  return item.kind === 'deduction' ? speaksFor(access, item.coachId, hasAccount) : access.isAdmin;
}

/** Những khoản đang chờ chính người này trả lời. */
export function awaitingAnswer(
  adjustments: readonly Adjustment[],
  access: Access,
  hasAccount: HasAccount,
): Adjustment[] {
  return adjustments.filter(
    (item) => item.status === 'pending' && canDecide(access, item, hasAccount),
  );
}
