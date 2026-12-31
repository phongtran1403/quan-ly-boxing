import type { Access } from '../domain/access';
import { TABLE_NAMES } from '../domain/schema';
import type { AppDatabase } from './db';

export class LocalDataError extends Error {}

/**
 * Chuẩn bị kho trong máy cho tài khoản vừa đăng nhập, rồi ghi nhớ quyền của nó.
 * - Cùng tài khoản, cùng phạm vi: giữ nguyên, đồng bộ tiếp.
 * - Dữ liệu của tài khoản khác, hoặc của phạm vi cũ: xoá, đọc lại từ máy chủ.
 * - Dữ liệu ghi lúc chưa có tài khoản: chủ phòng tập thì gửi hết lên; HLV thì không được trộn
 *   sổ riêng vào sổ phòng tập.
 */
export async function adoptAccount(db: AppDatabase, uid: string, access: Access): Promise<void> {
  await db.transaction('rw', [...TABLE_NAMES, 'meta'], async () => {
    const previous = await db.readMeta('session');
    const isSameScope =
      previous?.uid === uid &&
      previous.access.isAdmin === access.isAdmin &&
      previous.access.coachId === access.coachId;
    if (previous && !isSameScope) {
      for (const name of TABLE_NAMES) await db.anyRecords(name).clear();
      await db.meta.clear();
    }
    if (!previous && access.isAdmin)
      for (const name of TABLE_NAMES) await db.anyRecords(name).toCollection().modify({ dirty: 1 });
    if (!previous && !access.isAdmin && (await db.members.count()) > 0)
      throw new LocalDataError(
        'Máy này đang có sổ riêng chưa đồng bộ. Hãy tạo bản sao lưu, rồi xoá dữ liệu trên máy này ở Cài đặt trước khi đăng nhập bằng tài khoản HLV.',
      );
    await db.writeMeta('session', { uid, access });
  });
}
