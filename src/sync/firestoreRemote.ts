import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type Firestore,
} from 'firebase/firestore';
import { recordSchemas, type TableName } from '../domain/schema';
import type { RemoteRecord, RemoteStore } from './engine';

/**
 * Kho trên máy chủ: users/{uid}/records/{bảng}__{mã}.
 * Mỗi tài khoản chỉ đọc/ghi được nhánh của mình (xem firestore.rules).
 */
export function createFirestoreRemote(firestore: Firestore, uid: string): RemoteStore {
  const records = collection(firestore, 'users', uid, 'records');

  return {
    subscribe(since, onBatch, onError) {
      const changes = query(
        records,
        where('syncedAt', '>', Timestamp.fromMillis(since)),
        orderBy('syncedAt'),
      );
      return onSnapshot(
        changes,
        { includeMetadataChanges: true },
        (snapshot) => {
          const batch: RemoteRecord[] = [];
          let cursor = 0;
          for (const change of snapshot.docChanges()) {
            if (change.type === 'removed') continue;
            const value = change.doc.data();
            const syncedAt: unknown = value.syncedAt;
            if (!(syncedAt instanceof Timestamp) || !(value.table in recordSchemas)) continue;
            cursor = Math.max(cursor, syncedAt.toMillis());
            batch.push({
              table: value.table as TableName,
              id: String(value.id),
              updatedAt: Number(value.updatedAt),
              data: value.data as Record<string, unknown>,
            });
          }
          onBatch(batch, cursor, !snapshot.metadata.fromCache);
        },
        onError,
      );
    },

    async push(record) {
      const reference = doc(records, `${record.table}__${record.id}`);
      await runTransaction(firestore, async (transaction) => {
        const existing = await transaction.get(reference);
        if (existing.exists() && Number(existing.data().updatedAt) >= record.updatedAt) return;
        transaction.set(reference, { ...record, syncedAt: serverTimestamp() });
      });
    },
  };
}
