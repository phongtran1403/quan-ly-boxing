import { addDays, type ISODate } from './dates';
import type { MemberView } from './membership';
import type { Package } from './schema';

/** Một lượt cộng ngày cho nhiều người, dựng lại từ dấu vết ghi trên từng gói. */
export interface ExtensionBatch {
  id: string;
  on: ISODate;
  days: number;
  reason: string;
  packageIds: string[];
}

/** Người cộng ngày được: đang tập và gói hiện tại có ngày kết thúc. */
export function canExtend(view: MemberView): boolean {
  return !view.member.archived && view.current?.endOn != null;
}

/** Người còn hạn được chọn sẵn; người đã hết hạn thì HLV tự quyết. */
export function isExtendedByDefault(view: MemberView): boolean {
  return canExtend(view) && view.status !== 'expired';
}

export function withExtension<T extends Pick<Package, 'endOn' | 'extensions'>>(
  item: T,
  extension: Package['extensions'][number],
): T {
  // Gói không có hạn thì không có gì để cộng; cộng trùng một lượt thì giữ nguyên.
  if (!item.endOn || item.extensions.some(({ id }) => id === extension.id)) return item;
  return {
    ...item,
    endOn: addDays(item.endOn, extension.days),
    extensions: [...item.extensions, extension],
  };
}

export function withoutExtension<T extends Pick<Package, 'endOn' | 'extensions'>>(
  item: T,
  id: string,
): T {
  const extension = item.extensions.find((candidate) => candidate.id === id);
  if (!extension) return item;
  return {
    ...item,
    endOn: item.endOn && addDays(item.endOn, -extension.days),
    extensions: item.extensions.filter((candidate) => candidate.id !== id),
  };
}

/** Các lượt đã cộng, mới nhất trước. */
export function extensionBatches(
  packages: readonly Pick<Package, 'id' | 'extensions'>[],
): ExtensionBatch[] {
  const batches = new Map<string, ExtensionBatch>();
  for (const item of packages)
    for (const extension of item.extensions) {
      const batch = batches.get(extension.id) ?? { ...extension, packageIds: [] };
      batch.packageIds.push(item.id);
      batches.set(extension.id, batch);
    }
  return [...batches.values()].sort((a, b) => b.on.localeCompare(a.on));
}
